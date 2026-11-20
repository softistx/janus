import type { UserEvent } from '@softistx/janus';
import type { SendableEvent } from './event-types';
import type { Failure } from './request';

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
