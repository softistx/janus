import type { SendableEvent } from '../event-types';

/**
 * A delivery a queue refused at its insert, because what already waits for
 * its endpoint — or for its endpoint's group — has reached `maxPending`. It
 * was never queued: nothing sends it, and no `onGivingUp` reports it.
 */
export interface RefusedDelivery {
	readonly event: SendableEvent;
	/** The endpoint's id. */
	readonly endpoint: string;
	/** What `groupOf` answered for the endpoint; `null` without a `groupOf`. */
	readonly group: string | null;
	/** The cap that refused it. */
	readonly maxPending: number;
}

/**
 * The caps a queue keeps, so that one endpoint — in a sender of several
 * tenants, one tenant — neither takes every request in flight nor fills the
 * queue. **All optional, and none is a cap**: a queue given no limit claims
 * and inserts as it always did.
 *
 * `createMemoryWebhookQueue(limits)` takes them, and so does a durable queue
 * that supports them; `@softistx/janus-webhooks/conformance`'s
 * `describeWebhookQueueLimits` checks one that does.
 */
export interface WebhookQueueLimits {
	/**
	 * The most deliveries of one endpoint claimed at once, **across every
	 * process sharing the queue**: a claim skips an endpoint that has this
	 * many under a lease that has not ended. A slow receiver then holds this
	 * many of `concurrency`'s requests, never all of them.
	 */
	readonly maxInFlight?: number;
	/**
	 * The most deliveries of one endpoint the queue holds, waiting, claimed or
	 * waiting for a retry. An insert past it is **refused** — not queued, and
	 * reported to `onRefused` — and the insert's answer does not count it. The
	 * deliveries of the same event to other endpoints are inserted.
	 */
	readonly maxPending?: number;
	/**
	 * The group of an endpoint — its owner, its tenant — as a non-empty
	 * string. With it, `maxInFlight` and `maxPending` count **per group**
	 * instead of per endpoint: the owner of many endpoints gets one share.
	 * Called at each insert, before any I/O; it must answer the same group for
	 * the same endpoint in every process.
	 */
	readonly groupOf?: (endpoint: string) => string;
	/**
	 * Called once per delivery refused by `maxPending`, in the process that
	 * inserted. Without it, each is a `JANUS_WEBHOOK_REFUSED` warning — never
	 * silence. One that throws is a `JANUS_WEBHOOK_REPORT_FAILED` warning; the
	 * insert still answers.
	 */
	readonly onRefused?: (refused: RefusedDelivery) => void | Promise<void>;
}

/** `WebhookQueueLimits`, checked: what an adapter reads instead of the options. */
export interface CheckedWebhookQueueLimits {
	/** The cap, or `null` for none. */
	readonly maxInFlight: number | null;
	/** The cap, or `null` for none. */
	readonly maxPending: number | null;
	/**
	 * The endpoint's group, or `null` without a `groupOf`. A `TypeError` when
	 * `groupOf` answers anything but a non-empty string.
	 */
	groupOf(endpoint: string): string | null;
	/**
	 * Reports the deliveries of `event` to `endpoints` as refused: to
	 * `onRefused`, or as a warning each. Never rejects.
	 */
	refuse(event: SendableEvent, endpoints: readonly string[]): Promise<void>;
}

/**
 * Checks a queue's limits once, when the queue is made: a `TypeError` naming
 * `where` for a cap that is not a whole number, 1 or more, or a `groupOf` or
 * `onRefused` that is not a function. **For the author of a queue adapter**:
 * the adapter takes `WebhookQueueLimits` among its options, and reads them
 * through this, so every queue refuses and reports the same way.
 */
export function readWebhookQueueLimits(
	limits: WebhookQueueLimits | undefined,
	where: string,
): CheckedWebhookQueueLimits {
	const maxInFlight = capOf(limits?.maxInFlight, 'maxInFlight', where);
	const maxPending = capOf(limits?.maxPending, 'maxPending', where);
	const groupOf: unknown = limits?.groupOf;
	const onRefused: unknown = limits?.onRefused;
	for (const [name, hook] of [
		['groupOf', groupOf],
		['onRefused', onRefused],
	] as const) {
		if (hook !== undefined && typeof hook !== 'function') {
			throw new TypeError(`${where}: ${name} is a function`);
		}
	}
	const group = groupOf as WebhookQueueLimits['groupOf'];
	const report = onRefused as WebhookQueueLimits['onRefused'];

	return {
		maxInFlight,
		maxPending,
		groupOf(endpoint) {
			if (group === undefined) return null;
			const answer: unknown = group(endpoint);
			if (typeof answer !== 'string' || answer === '') {
				throw new TypeError(
					`${where}: groupOf answers a non-empty string for every endpoint`,
				);
			}
			return answer;
		},
		async refuse(event, endpoints) {
			for (const endpoint of endpoints) {
				const cap = maxPending ?? 0;
				if (report === undefined) {
					process.emitWarning(
						`webhooks: the queue refused ${event.type} ${event.id} to endpoint ${endpoint}: ${cap} deliveries already wait (maxPending)`,
						{ code: 'JANUS_WEBHOOK_REFUSED' },
					);
					continue;
				}
				try {
					await report({
						event,
						endpoint,
						group: group === undefined ? null : group(endpoint),
						maxPending: cap,
					});
				} catch (failure) {
					process.emitWarning(
						`webhooks: onRefused failed on ${event.type} ${event.id}: ${failure instanceof Error ? failure.name : typeof failure}`,
						{ code: 'JANUS_WEBHOOK_REPORT_FAILED' },
					);
				}
			}
		},
	};
}

/** A cap, or `null` for none: a whole number, 1 or more. */
function capOf(cap: unknown, name: string, where: string): number | null {
	if (cap === undefined) return null;
	if (!Number.isSafeInteger(cap) || (cap as number) < 1) {
		throw new TypeError(
			`${where}: ${name} is a whole number of deliveries, 1 or more`,
		);
	}
	return cap as number;
}
