import type { GivingUp } from '../deliver';
import type { Settings } from '../options';
import { bodyOf } from '../payload';
import type { QueuedDelivery, WebhookQueue } from '../queue/types';
import type { Report, ReportAttempt } from '../report';
import { type Outcome, post, type Target } from '../request';
import { resolveTargets } from '../resolve';
import { type Guard, nameOf } from './guard';

/** What one delivery claimed becomes: delivered, retried, or given up. */
export interface Sender {
	/** One attempt: then delivered, retried, or given up. */
	attempt(claimed: QueuedDelivery): Promise<void>;
	/** Gives up a delivery claimed without an attempt: its claim is not counted. */
	abandon(claimed: QueuedDelivery, why: GivingUp['why']): Promise<void>;
}

/** What a sender writes to, reports through, and asks before a retry. */
interface SenderContext {
	readonly queue: WebhookQueue;
	readonly settings: Settings;
	readonly report: Report;
	readonly reportAttempt: ReportAttempt;
	readonly guard: Guard;
	/** Whether a failure with a retry left is retried, or given up as `closed`. */
	readonly retries: () => boolean;
	/** Called with the instant a retry scheduled falls due. */
	readonly remind: (dueAt: number) => void;
}

/** Binds the attempt and the give-up to one worker's queue, settings and report. */
export function senderOf(context: SenderContext): Sender {
	return {
		attempt: (claimed) => attempt(context, claimed),
		abandon: (claimed, why) => abandon(context, claimed, why),
	};
}

/** The endpoint a delivery names, or why it cannot be had now. */
type Lookup =
	| { readonly target: Target | undefined }
	| { readonly failed: Outcome };

/**
 * The endpoint a delivery names, by the key the queue holds it under: in
 * the static list, or — with `endpoints(event)` — as the function returns it
 * **now**, so a rotated secret or a disabled endpoint is honoured by this
 * attempt. A function that fails is a failed attempt, retried: its
 * delivery is not lost to a tenant database that blinked.
 */
async function lookup(
	settings: Settings,
	claimed: QueuedDelivery,
): Promise<Lookup> {
	if (settings.resolve === null) {
		return {
			target: settings.targets.find((one) => one.key === claimed.endpoint),
		};
	}
	try {
		const targets = await resolveTargets(
			settings.resolve,
			claimed.event,
			'webhooks',
		);
		return { target: targets.find((one) => one.key === claimed.endpoint) };
	} catch (failure) {
		process.emitWarning(
			`webhooks: endpoints(event) failed on ${claimed.event.type} ${claimed.event.id} (${nameOf(failure)}) — counted as a failed attempt`,
			{ code: 'JANUS_WEBHOOK_RESOLVE_FAILED' },
		);
		return {
			failed: {
				failed: { status: null, error: nameOf(failure) },
				status: null,
				durationMs: 0,
			},
		};
	}
}

/**
 * Reports, then removes: a crash between the two reports it twice, where
 * the other order could lose the report.
 *
 * The lease is extended **before** the report — an attempt may have spent
 * most of it — and then every third of it while `onGivingUp` runs, so no
 * other claim takes the delivery meanwhile. When the extension answers
 * anything but `true`, another claim holds the delivery, or the queue
 * cannot say: nothing is reported, and whoever claims it next decides.
 */
async function giveUp(
	context: SenderContext,
	claimed: QueuedDelivery,
	attempts: number,
	reason: GivingUp,
	target: Target | undefined,
): Promise<void> {
	const { queue, settings, report, guard } = context;
	const { id, lease, event } = claimed;
	const extend = () =>
		guard.call('extendLease', () =>
			queue.extendLease(id, lease, new Date(Date.now() + settings.leaseMs)),
		);
	if ((await extend()) !== true) return;
	const heartbeat = setInterval(() => void extend(), settings.leaseMs / 3);
	heartbeat.unref?.();
	try {
		const url = target?.url ?? null;
		const endpoint = target?.endpoint ?? claimed.endpoint;
		await report(
			{ event, url, endpoint, attempts },
			reason,
			target?.origin ?? null,
		);
	} finally {
		clearInterval(heartbeat);
	}
	await guard.call('deleteDelivery', () => queue.deleteDelivery(id, lease));
}

/** Gives up a delivery claimed without an attempt: its claim is not counted. */
async function abandon(
	context: SenderContext,
	claimed: QueuedDelivery,
	why: GivingUp['why'],
): Promise<void> {
	const found =
		why === 'endpointRemoved'
			? undefined
			: await lookup(context.settings, claimed);
	return giveUp(
		context,
		claimed,
		claimed.attempts - 1,
		{ why, ...(claimed.failed ?? { status: null, error: null }) },
		found && 'target' in found ? found.target : undefined,
	);
}

/**
 * The request, signed and posted — or, for a delivery whose event cannot
 * be written as a body, a failed attempt without a request: an adapter
 * that answers a broken event must not loop on it for ever.
 */
async function request(
	settings: Settings,
	target: Target,
	claimed: QueuedDelivery,
): Promise<Outcome> {
	let body: string;
	try {
		body = bodyOf(claimed.event);
	} catch (failure) {
		process.emitWarning(
			`webhooks: the queue answered a delivery that cannot be sent (${nameOf(failure)}) — counted as a failed attempt`,
			{ code: 'JANUS_WEBHOOK_QUEUE_FAILED' },
		);
		return {
			failed: { status: null, error: nameOf(failure) },
			status: null,
			durationMs: 0,
		};
	}
	const { send, timeoutMs } = settings;
	return post(target, claimed.event, body, send, timeoutMs);
}

/** One attempt: then delivered, retried, or given up. */
async function attempt(
	context: SenderContext,
	claimed: QueuedDelivery,
): Promise<void> {
	const { queue, settings, guard } = context;
	const found = await lookup(settings, claimed);
	const target = 'target' in found ? found.target : undefined;
	// An endpoint no longer there, or switched off: nothing is sent to it.
	if ('target' in found && (target === undefined || target.disabled)) {
		return giveUp(
			context,
			claimed,
			claimed.attempts - 1,
			{
				why: 'endpointRemoved',
				...(claimed.failed ?? { status: null, error: null }),
			},
			target,
		);
	}
	const { id, lease } = claimed;
	const outcome =
		'failed' in found
			? found.failed
			: await request(settings, target as Target, claimed);
	const { failed } = outcome;
	const delay = settings.delays[claimed.attempts - 1];
	const willRetry = failed !== null && delay !== undefined && context.retries();
	if (failed === null) {
		await guard.call('deleteDelivery', () => queue.deleteDelivery(id, lease));
	} else if (!willRetry) {
		const why = delay === undefined ? 'retriesRanOut' : 'closed';
		await giveUp(
			context,
			claimed,
			claimed.attempts,
			{ why, ...failed },
			target,
		);
	} else {
		// From the end of the attempt, as the schedule says.
		const dueAt = Date.now() + delay;
		const kept = await guard.call('scheduleRetry', () =>
			queue.scheduleRetry(id, lease, new Date(dueAt), failed),
		);
		if (kept === true) context.remind(dueAt);
	}
	// After the queue has the outcome, so a slow hook never costs a lease.
	if (target !== undefined && 'target' in found) {
		await context.reportAttempt({
			event: claimed.event,
			url: target.url,
			endpoint: target.endpoint,
			attempt: claimed.attempts,
			status: outcome.status,
			error: failed?.error ?? null,
			durationMs: outcome.durationMs,
			delivered: failed === null,
			willRetry,
		});
	}
}
