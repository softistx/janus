import type { Duration, UserEvent } from '@softistx/janus';
import type { SendableEvent } from './event-types';
import { settingsOf } from './options';
import type { WebhookQueue } from './queue/types';
import { attemptReporterOf, reporterOf } from './report';
import {
	bodyFor,
	deliverable,
	type Failure,
	type Target,
	type WebhookEndpoint,
} from './request';
import { type EndpointResolver, resolveTargets } from './resolve';
import { startWorker } from './worker';

export type { EndpointResolver, Failure, WebhookEndpoint };

/** One event on its way to one endpoint. */
export interface Delivery<E extends SendableEvent = UserEvent> {
	readonly event: E;
	/**
	 * The endpoint's URL — or `null` for a delivery given up as
	 * `endpointRemoved`: a queue holds the endpoint's id and never its URL,
	 * and no endpoint configured has that id any more.
	 */
	readonly url: string | null;
	/**
	 * The endpoint's id: its `id`, or the one `webhooks()` gave it — a hash
	 * of its URL with a `queue`, its position in `endpoints` without one.
	 */
	readonly endpoint: string;
	/** How many requests were sent: `0` for one given up before its first. */
	readonly attempts: number;
}

/** Why a delivery was given up, and what its last attempt got. */
export interface GivingUp extends Failure {
	/**
	 * `retriesRanOut`: every attempt failed. `closed`: `close()` came first —
	 * the delivery waited for a retry, failed after the call, or its event
	 * arrived after it; never with a `queue`, which keeps them for the next
	 * process. `endpointRemoved`: it waited in the queue, for longer than
	 * `orphanGrace`, for an endpoint no process is configured with any more.
	 */
	readonly why: 'retriesRanOut' | 'closed' | 'endpointRemoved';
}

/** One request sent — what `onAttempt` is told, once it is settled. */
export interface Attempt<E extends SendableEvent = UserEvent> {
	readonly event: E;
	/** The endpoint's URL. It may hold a token: log it with care. */
	readonly url: string;
	/** The endpoint's id, as in a `Delivery`. */
	readonly endpoint: string;
	/** Which request this was: `1` for the first. */
	readonly attempt: number;
	/** The response's status, or `null` when there was none. */
	readonly status: number | null;
	/** The failure's name — `TimeoutError`, `TypeError` — or `null`. */
	readonly error: string | null;
	/** From the request's start to its answer or failure. */
	readonly durationMs: number;
	/** Whether it got a `2xx`: the delivery is then done. */
	readonly delivered: boolean;
	/**
	 * Whether the delivery waits for another attempt. `false` once it
	 * succeeded or is given up (`onGivingUp` is told of that one).
	 */
	readonly willRetry: boolean;
}

export interface WebhooksOptions<E extends SendableEvent = UserEvent> {
	/**
	 * Where events go: a list, fixed at construction — or a function that
	 * returns an event's endpoints, called when the event is sent and again at
	 * each attempt, so that **one queue serves many tenants** and a rotated
	 * secret or a disabled endpoint is honoured by a retry. Every endpoint it
	 * returns needs an `id`: the queue keeps nothing else of it.
	 */
	readonly endpoints:
		| readonly WebhookEndpoint<E['type']>[]
		| EndpointResolver<E>;
	/**
	 * How long to wait before each retry. The Standard Webhooks schedule when
	 * absent — `5s`, `5m`, `30m`, `2h`, `5h`, `10h`, `10h`: eight attempts
	 * over a day and more. `[]` sends once.
	 */
	readonly retries?: readonly Duration[];
	/** How long one request may take. `'10s'` when absent. */
	readonly timeout?: Duration;
	/**
	 * Called once for each delivery given up. Absent, a
	 * `JANUS_WEBHOOK_GAVE_UP` warning says so instead: never silence.
	 */
	readonly onGivingUp?: (
		delivery: Delivery<E>,
		reason: GivingUp,
	) => void | Promise<void>;
	/**
	 * Called after each request is settled — delivery logs, metrics, disabling
	 * an endpoint after repeated failures. A hook that throws or rejects
	 * changes nothing: a `JANUS_WEBHOOK_REPORT_FAILED` warning says so. The
	 * attempt's slot is held until it returns: keep it quick.
	 */
	readonly onAttempt?: (attempt: Attempt<E>) => void | Promise<void>;
	/** The `fetch` requests go through. The global one when absent. */
	readonly fetch?: typeof fetch;
	/**
	 * Where deliveries wait between the event and their last attempt, shared
	 * by every process that passes the same one: a retry outlives the process
	 * that failed it. Absent, they wait in this process's memory, and a crash
	 * loses them.
	 */
	readonly queue?: WebhookQueue;
	/** How many requests this process sends at once, all endpoints together. `64` when absent. */
	readonly concurrency?: number;
	/**
	 * How often the `queue` is asked for what other processes left due, give
	 * or take a fifth. `'1s'` when absent. With a `queue` only.
	 */
	readonly poll?: Duration;
	/**
	 * How long a claimed delivery is hidden from every other process: longer
	 * than `timeout`, so no request is sent twice at once. `timeout` plus
	 * `'30s'` when absent.
	 */
	readonly lease?: Duration;
	/**
	 * How long a delivery to an endpoint no process is configured with may
	 * wait before it is given up as `endpointRemoved` — long enough for a
	 * rolling deploy that adds or removes one. `'24h'` when absent. With a
	 * `queue` only.
	 */
	readonly orphanGrace?: Duration;
	/**
	 * `false`: insert-only. The listener (and `redeliver`) put deliveries in
	 * the `queue` and this process claims and sends nothing: a worker
	 * process, passing the same `queue` and endpoints with `deliver` left
	 * out, sends them. `true` when absent. Needs a `queue`.
	 */
	readonly deliver?: boolean;
}

/** What `webhooks()` answers: the listener `janus({ events })` takes, and `close`. */
export interface Webhooks<E extends SendableEvent = UserEvent> {
	/**
	 * With a `queue`, resolves once the event's deliveries are in it, and
	 * rejects when the queue does — `janus` then warns with the event's id.
	 * Without one, answers nothing: the deliveries wait in memory, which
	 * cannot fail. With `endpoints` a function, always answers a promise, which
	 * rejects when the function does or returns what is not endpoints.
	 */
	(event: E): Promise<void> | undefined;
	/**
	 * Waits for the inserts under way and the requests in flight. Without a
	 * `queue`, first sends every delivery due at the call, then gives up what
	 * still waits for a retry as `closed` — call it on shutdown, or a process
	 * that exits loses them without a word. With one, claims nothing more
	 * and gives up nothing: what waits is sent by the next process.
	 */
	close(): Promise<void>;
	/**
	 * Puts `event` back in the `queue` for one endpoint, due now, keeping its
	 * id — so the receiver sees the same `webhook-id` and can deduplicate.
	 * Pass the event as the application stored it. Answers `true` when a
	 * delivery was added, `false` when one for that event and endpoint still
	 * waits (it is kept as it is). Rejects with a `TypeError` when there is
	 * no `queue`, after `close()`, when `endpointId` is not one of the
	 * endpoints (for a function, the ones it returns for `event`) or when
	 * that endpoint is `disabled`. The endpoint's `types` do not apply: the
	 * redelivery is explicit. The attempts start afresh, with the retry
	 * schedule, and the secrets are read at each attempt.
	 */
	redeliver(event: E, endpointId: string): Promise<boolean>;
}

/**
 * Signs user events and posts them to your endpoints, retrying on failure:
 * the listener to hand `janus({ events })`.
 *
 * ```ts
 * const listener = webhooks({ endpoints: [{ url, secrets: [secret] }] });
 * const auth = janus({ ..., events: listener });
 * process.on('SIGTERM', () => listener.close());
 * ```
 *
 * A request succeeds on a `2xx`, and nothing else: a redirect is not
 * followed, and counts as a failure. Every delivery goes through a queue —
 * the `queue` passed, or one in memory — and the listener waits for the
 * insert only: the first request starts at once, and no flow waits on an
 * endpoint.
 */
export function webhooks<E extends SendableEvent = UserEvent>(
	options: WebhooksOptions<E>,
): Webhooks<E> {
	const where = 'webhooks';
	const settings = settingsOf(
		options as unknown as WebhooksOptions<SendableEvent>,
		where,
	);
	const { targets, resolve } = settings;
	const durable = settings.queue !== null;
	const giveUp = reporterOf(
		options.onGivingUp as WebhooksOptions<SendableEvent>['onGivingUp'],
	);
	const worker = startWorker(
		settings,
		giveUp,
		attemptReporterOf(
			options.onAttempt as WebhooksOptions<SendableEvent>['onAttempt'],
		),
	);
	let closed = false;

	/** Sends `event` to the targets whose types take it: waits for the insert with a queue. */
	const dispatch = (
		event: SendableEvent,
		candidates: readonly Target[],
	): Promise<void> | undefined => {
		const to = candidates.filter(
			(target) =>
				!target.disabled &&
				(target.types === null || target.types.has(event.type)),
		);
		// No endpoint takes this type: nothing to insert, nothing to wait for.
		if (to.length === 0) return undefined;
		if (closed && !durable) {
			for (const { url, endpoint, origin } of to) {
				const delivery: Delivery<SendableEvent> = {
					event,
					url,
					endpoint,
					attempts: 0,
				};
				const reason = { why: 'closed', status: null, error: null } as const;
				void giveUp(delivery, reason, origin);
			}
			return undefined;
		}
		const inserted = worker.accept(
			event,
			to.map((target) => target.key),
		);
		return durable ? inserted.then(() => undefined) : undefined;
	};

	const listener = (given: E): Promise<void> | undefined => {
		// Once, before any insert: an event that is not one is a mistake of
		// the caller's, refused at once rather than retried for a day.
		bodyFor(given, where);
		const event = deliverable<SendableEvent>(given);
		if (resolve === null) return dispatch(event, targets);
		return (async () => {
			await dispatch(event, await resolveTargets(resolve, event, where));
		})();
	};

	return Object.assign(listener, {
		async close() {
			closed = true;
			await worker.close();
		},
		async redeliver(given: E, endpointId: string): Promise<boolean> {
			if (!durable) {
				throw new TypeError(
					`${where}: redeliver needs a queue — without one a delivery lives in this process's memory only`,
				);
			}
			if (closed)
				throw new TypeError(`${where}: redeliver after close(): closed`);
			bodyFor(given, where);
			const event = deliverable<SendableEvent>(given);
			const candidates =
				resolve === null
					? targets
					: await resolveTargets(resolve, event, where);
			const target = candidates.find((one) => one.key === endpointId);
			if (target === undefined) {
				throw new TypeError(
					`${where}: redeliver found no endpoint "${endpointId}" for this event`,
				);
			}
			if (target.disabled) {
				throw new TypeError(
					`${where}: redeliver: endpoint "${endpointId}" is disabled`,
				);
			}
			return (await worker.accept(event, [target.key])) > 0;
		},
	});
}
