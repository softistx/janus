import { randomUUID } from 'node:crypto';
import { isWebhookEvent, type SendableEvent } from '../event-types';
import type { Failure } from '../request';
import type { CheckedWebhookQueueLimits } from './limits';
import type { QueuedDelivery } from './types';

/** One delivery as the map holds it: `due` is the lease's end while claimed. */
export interface Held {
	readonly event: SendableEvent;
	readonly endpoint: string;
	attempts: number;
	failed: Failure | null;
	lease: string | null;
	due: number;
}

/** What one memory queue holds, and the caps it keeps. */
export interface State {
	readonly held: Map<string, Held>;
	readonly caps: CheckedWebhookQueueLimits;
	/** Each endpoint's group, as of its last insert: none without a `groupOf`. */
	readonly groups: Map<string, string>;
}

/** The deliveries of one endpoint due at `at`, earliest first. */
export function dueOf(
	held: ReadonlyMap<string, Held>,
	endpoint: string,
	at: number,
): [string, Held][] {
	return [...held]
		.filter(([, one]) => one.endpoint === endpoint && one.due <= at)
		.sort(([, a], [, b]) => a.due - b.due);
}

/** What a cap counts for `endpoint`: its group when it has one, or itself. */
export function unitOf(state: State, endpoint: string): string {
	const group = state.groups.get(endpoint);
	return group === undefined ? `e:${endpoint}` : `g:${group}`;
}

/** How many deliveries of `unit` pass `counted`. */
export function countOf(
	state: State,
	unit: string,
	counted: (one: Held) => boolean,
): number {
	let count = 0;
	for (const one of state.held.values()) {
		if (unitOf(state, one.endpoint) === unit && counted(one)) count += 1;
	}
	return count;
}

/**
 * Claims up to `limit` deliveries due at `at`, endpoint by endpoint in the
 * order given: each counts an attempt, and gets a lease of its own. With a
 * `maxInFlight`, an endpoint is left once its unit has that many claimed
 * under a lease that has not ended at `at`.
 */
export function claim(
	state: State,
	endpoints: readonly string[],
	at: number,
	leaseUntil: Date,
	limit: number,
): QueuedDelivery[] {
	const { held, caps } = state;
	const claimed: QueuedDelivery[] = [];
	const flying = new Map<string, number>();
	for (const endpoint of new Set(endpoints)) {
		const unit = unitOf(state, endpoint);
		if (caps.maxInFlight !== null && !flying.has(unit)) {
			flying.set(
				unit,
				countOf(state, unit, (one) => one.lease !== null && one.due > at),
			);
		}
		for (const [id, one] of dueOf(held, endpoint, at)) {
			if (claimed.length >= limit) return claimed;
			const inFlight = flying.get(unit) ?? 0;
			if (caps.maxInFlight !== null && inFlight >= caps.maxInFlight) break;
			flying.set(unit, inFlight + 1);
			one.attempts += 1;
			one.lease = randomUUID();
			one.due = leaseUntil.getTime();
			claimed.push(queuedOf(id, one, one.lease));
		}
	}
	return claimed;
}

function queuedOf(id: string, one: Held, lease: string): QueuedDelivery {
	return {
		id,
		event: copyEvent(one.event),
		endpoint: one.endpoint,
		attempts: one.attempts,
		failed: one.failed === null ? null : { ...one.failed },
		lease,
	};
}

/**
 * The five fields of a user event, and `provider` when it has one — or the
 * four of a generic event, `data` copied: what an adapter stores.
 */
export function copyEvent(event: SendableEvent): SendableEvent {
	if (isWebhookEvent(event)) {
		return Object.freeze({
			id: event.id,
			type: event.type,
			occurredAt: new Date(event.occurredAt.getTime()),
			data: structuredClone(event.data),
		});
	}
	return Object.freeze({
		id: event.id,
		type: event.type,
		occurredAt: new Date(event.occurredAt.getTime()),
		userId: event.userId,
		userType: event.userType,
		...(event.provider === undefined ? {} : { provider: event.provider }),
	});
}
