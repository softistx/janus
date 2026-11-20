import { createHash } from 'node:crypto';
import { type Duration, parseDuration } from '@softistx/janus';
import type { WebhooksOptions } from './deliver';
import type { SendableEvent } from './event-types';
import { QUEUE_METHODS, type WebhookQueue } from './queue/types';
import { type Target, targetOf, type WebhookEndpoint } from './request';
import type { EndpointResolver } from './resolve';

/** The Standard Webhooks retry schedule, after a first attempt at once. */
const SCHEDULE: readonly Duration[] = [
	'5s',
	'5m',
	'30m',
	'2h',
	'5h',
	'10h',
	'10h',
];

/** The longest delay `setTimeout` keeps: 2³¹ − 1 ms, about 24.8 days. */
export const LONGEST = 2 ** 31 - 1;

/** The least a lease must exceed `timeout` by. */
const LEASE_MARGIN = 1_000;
/** What the default lease exceeds `timeout` by. */
const DEFAULT_LEASE_MARGIN = 30_000;

/** `webhooks()`'s options, checked once when it is called. */
export interface Settings {
	/** The static endpoints: none when `endpoints` is a function. */
	readonly targets: readonly Target[];
	/**
	 * The `endpoints(event)` function, or `null` for a static list. Every
	 * delivery is then claimed whatever its endpoint, and its endpoint is
	 * resolved again at each attempt.
	 */
	readonly resolve: EndpointResolver | null;
	/** The delay before each retry, in ms: `delays[n]` follows attempt `n + 1`. */
	readonly delays: readonly number[];
	readonly timeoutMs: number;
	readonly send: typeof fetch;
	/** The queue passed, or `null`: then deliveries wait in this process's memory. */
	readonly queue: WebhookQueue | null;
	/** How many requests this process sends at once, all endpoints together. */
	readonly concurrency: number;
	/** How long a claim hides a delivery from every other claim. */
	readonly leaseMs: number;
	/** How often a queue is asked for what other processes left due. */
	readonly pollMs: number;
	/** How long a delivery to an endpoint no longer configured waits before it is given up. */
	readonly orphanGraceMs: number;
	/** `false`: insert-only, another process claims and sends. */
	readonly deliver: boolean;
}

/** The options checked, or a wiring refusal: a `TypeError`, never a request's. */
export function settingsOf(
	options: WebhooksOptions<SendableEvent>,
	where: string,
): Settings {
	const resolve: unknown =
		typeof options?.endpoints === 'function' ? options.endpoints : null;
	if (
		resolve === null &&
		(!Array.isArray(options?.endpoints) || options.endpoints.length === 0)
	) {
		throw new TypeError(
			`${where}: pass at least one endpoint — or a function that returns them for an event`,
		);
	}
	const queue = queueOf(options.queue, where);
	const timeoutMs = parseDuration(
		options.timeout ?? '10s',
		`${where}: timeout`,
	);
	const deliver: unknown = options.deliver ?? true;
	if (typeof deliver !== 'boolean') {
		throw new TypeError(`${where}: deliver is true or false`);
	}
	if (!deliver && queue === null) {
		throw new TypeError(
			`${where}: deliver: false needs a queue — deliveries wait in it for another process to send`,
		);
	}
	return {
		deliver,
		targets: resolve === null ? targetsOf(options, queue !== null, where) : [],
		resolve: resolve as EndpointResolver | null,
		delays: delaysOf(options.retries, where),
		timeoutMs,
		send: options.fetch ?? fetch,
		queue,
		...queueingOf(options, queue !== null, timeoutMs, where),
	};
}

/**
 * The endpoints, each with its id — and no two with one id, which would
 * make two endpoints one delivery.
 */
function targetsOf(
	options: WebhooksOptions<SendableEvent>,
	durable: boolean,
	where: string,
): Target[] {
	const endpoints = options.endpoints as readonly WebhookEndpoint<string>[];
	// With a queue, an id outlives the process, so it cannot be a position:
	// removing the first endpoint would hand its deliveries to the second.
	// It is never the URL either, whose query may hold a token.
	const targets = endpoints.map((endpoint, index) => {
		const target = targetOf(endpoint, where, (href) =>
			durable
				? createHash('sha256').update(href).digest('hex').slice(0, 32)
				: String(index),
		);
		// Without one, the memory queue keys each by its position, which no
		// two share: an id, written or not, only names it in a Delivery.
		return durable ? target : { ...target, key: String(index) };
	});
	// With a queue every id is a key, so none may repeat. Without one only
	// the ids written must differ: no position is a key they could take.
	const named = durable
		? targets.map((one) => one.endpoint)
		: endpoints.flatMap((one) => (one.id === undefined ? [] : [one.id]));
	if (new Set(named).size !== named.length) {
		throw new TypeError(
			`${where}: two endpoints have one id — give each an id of its own; with a queue, two with the same url need one`,
		);
	}
	return targets;
}

/** The delay before each retry, in ms. */
function delaysOf(
	retries: WebhooksOptions<SendableEvent>['retries'],
	where: string,
): number[] {
	const list: unknown = retries ?? SCHEDULE;
	if (!Array.isArray(list)) {
		throw new TypeError(`${where}: retries is a list of durations`);
	}
	return list.map((delay: Duration) => {
		const ms = parseDuration(delay, `${where}: retries`);
		// The worker caps a retry's reminder at LONGEST, since setTimeout
		// fires at once past it, and the reminder claims as of the retry's
		// due time: a retry meant for a month later would be sent after
		// 24.8 days.
		if (ms > LONGEST) {
			throw new TypeError(`${where}: retries wait at most 24 days each`);
		}
		return ms;
	});
}

/** The queue passed, checked method by method for a JavaScript caller. */
function queueOf(queue: unknown, where: string): WebhookQueue | null {
	if (queue === undefined) return null;
	const missing = QUEUE_METHODS.find(
		(method) =>
			typeof (queue as Record<string, unknown> | null)?.[method] !== 'function',
	);
	if (missing !== undefined) {
		throw new TypeError(
			`${where}: queue is not a WebhookQueue — it has no ${missing}`,
		);
	}
	return queue as WebhookQueue;
}

/** How deliveries are claimed: `concurrency`, `lease`, `poll`, `orphanGrace`. */
function queueingOf(
	options: WebhooksOptions<SendableEvent>,
	durable: boolean,
	timeoutMs: number,
	where: string,
): Pick<Settings, 'concurrency' | 'leaseMs' | 'pollMs' | 'orphanGraceMs'> {
	const concurrency: unknown = options.concurrency ?? 64;
	if (!Number.isSafeInteger(concurrency) || (concurrency as number) < 1) {
		throw new TypeError(
			`${where}: concurrency is a whole number of requests, 1 or more`,
		);
	}
	if (
		!durable &&
		(options.poll !== undefined || options.orphanGrace !== undefined)
	) {
		throw new TypeError(
			`${where}: poll and orphanGrace take effect with a queue only — pass one, or leave them out`,
		);
	}
	return {
		concurrency: concurrency as number,
		leaseMs: leaseOf(options.lease, timeoutMs, where),
		pollMs: timerOf(options.poll ?? '1s', 'poll', where),
		orphanGraceMs: parseDuration(
			options.orphanGrace ?? '24h',
			`${where}: orphanGrace`,
		),
	};
}

/**
 * How long a claim hides a delivery. A request is aborted at `timeout`, so a
 * lease a margin past it covers the whole request, and leaves the margin to
 * extend the lease before the report of a failure: no other claim takes a
 * delivery still being sent, or reported.
 */
function leaseOf(
	lease: Duration | undefined,
	timeoutMs: number,
	where: string,
): number {
	if (lease === undefined) {
		const ms = timeoutMs + DEFAULT_LEASE_MARGIN;
		if (ms > LONGEST) {
			throw new TypeError(
				`${where}: timeout is too long — the default lease, timeout plus 30s, waits at most 24 days`,
			);
		}
		return ms;
	}
	const ms = timerOf(lease, 'lease', where);
	if (ms < timeoutMs + LEASE_MARGIN) {
		throw new TypeError(
			`${where}: lease must be at least timeout plus 1s — a request that outlives its lease is sent twice`,
		);
	}
	return ms;
}

/** A duration a timer waits for: at most what `setTimeout` keeps. */
function timerOf(value: Duration, name: string, where: string): number {
	const ms = parseDuration(value, `${where}: ${name}`);
	if (ms > LONGEST) {
		throw new TypeError(`${where}: ${name} waits at most 24 days`);
	}
	return ms;
}
