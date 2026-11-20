import { randomUUID } from 'node:crypto';
import { isWebhookEvent, type SendableEvent } from '../event-types';
import type { Failure } from '../request';
import {
	type CheckedWebhookQueueLimits,
	readWebhookQueueLimits,
	type WebhookQueueLimits,
} from './limits';
import type { QueuedDelivery, WebhookQueue } from './types';

/** One delivery as the map holds it: `due` is the lease's end while claimed. */
interface Held {
	readonly event: SendableEvent;
	readonly endpoint: string;
	attempts: number;
	failed: Failure | null;
	lease: string | null;
	due: number;
}

/** What one memory queue holds, and the caps it keeps. */
interface State {
	readonly held: Map<string, Held>;
	readonly caps: CheckedWebhookQueueLimits;
	/** Each endpoint's group, as of its last insert: none without a `groupOf`. */
	readonly groups: Map<string, string>;
}

/**
 * The reference queue, in memory: what `webhooks()` uses when it is given
 * none, and what an adapter author compares against.
 *
 * **Shipped and documented, not a test helper**: pass one to two
 * `webhooks()` in a test, and the second takes over what the first left —
 * the way two processes share a Redis. It favours being obviously right over
 * being fast — every claim scans — and keeps the rules for real:
 *
 * - each method does all its work before its first `await`, so it is atomic
 *   on one event loop, and two claims never answer the same delivery;
 * - every event is copied in and out, so a caller cannot reach the queue by
 *   mutating what it passed or got back.
 *
 * It holds nothing beyond the process: a queue that outlives a restart is an
 * adapter's, on a database every process reaches.
 *
 * `limits` caps what one endpoint — or one group of them — may have claimed
 * at once and waiting: see `WebhookQueueLimits`. Without it nothing is capped.
 */
export function createMemoryWebhookQueue(
	limits?: WebhookQueueLimits,
): WebhookQueue {
	const held = new Map<string, Held>();
	const caps = readWebhookQueueLimits(limits, 'createMemoryWebhookQueue');
	const state: State = { held, caps, groups: new Map() };
	/** The endpoint the last orphan claim took its first delivery from. */
	let cursor: string | null = null;

	return {
		async insertDeliveries(event, endpoints, dueAt) {
			// Every group is read first: a `groupOf` that throws inserts nothing.
			const targets = [...new Set(endpoints)].map(
				(endpoint) => [endpoint, caps.groupOf(endpoint)] as const,
			);
			const refused: string[] = [];
			let inserted = 0;
			for (const [endpoint, group] of targets) {
				const id = `${event.id}:${event.type}:${endpoint}`;
				if (held.has(id)) continue;
				const unit = group === null ? `e:${endpoint}` : `g:${group}`;
				if (
					caps.maxPending !== null &&
					countOf(state, unit, () => true) >= caps.maxPending
				) {
					refused.push(endpoint);
					continue;
				}
				if (group !== null) state.groups.set(endpoint, group);
				held.set(id, {
					event: copyEvent(event),
					endpoint,
					attempts: 0,
					failed: null,
					lease: null,
					due: dueAt.getTime(),
				});
				inserted += 1;
			}
			if (refused.length > 0) await caps.refuse(event, refused);
			return inserted;
		},

		async claimDeliveries(endpoints, now, leaseUntil, limit) {
			return claim(state, endpoints, now.getTime(), leaseUntil, limit);
		},

		async claimOrphanedDeliveries(known, dueBefore, leaseUntil, limit) {
			const kept = new Set(known);
			const orphaned = [
				...new Set([...held.values()].map((one) => one.endpoint)),
			]
				.filter((endpoint) => !kept.has(endpoint))
				.sort();
			// From a rotating start: after the endpoint the last claim began
			// with, so one endpoint's backlog does not take every claim.
			const after = cursor;
			const first =
				after === null
					? 0
					: Math.max(
							0,
							orphaned.findIndex((endpoint) => endpoint > after),
						);
			const claimed = claim(
				state,
				[...orphaned.slice(first), ...orphaned.slice(0, first)],
				dueBefore.getTime(),
				leaseUntil,
				limit,
			);
			cursor = claimed[0]?.endpoint ?? cursor;
			return claimed;
		},

		async extendLease(id, lease, until) {
			const one = leased(held, id, lease);
			if (one === null) return false;
			one.due = until.getTime();
			return true;
		},

		async scheduleRetry(id, lease, dueAt, failed) {
			const one = leased(held, id, lease);
			if (one === null) return false;
			one.failed = { status: failed.status, error: failed.error };
			one.lease = null;
			one.due = dueAt.getTime();
			return true;
		},

		async deleteDelivery(id, lease) {
			const one = leased(held, id, lease);
			if (one === null) return false;
			held.delete(id);
			const { endpoint } = one;
			if (![...held.values()].some((other) => other.endpoint === endpoint)) {
				state.groups.delete(endpoint);
			}
			return true;
		},
	};
}

/** The deliveries of one endpoint due at `at`, earliest first. */
function dueOf(
	held: ReadonlyMap<string, Held>,
	endpoint: string,
	at: number,
): [string, Held][] {
	return [...held]
		.filter(([, one]) => one.endpoint === endpoint && one.due <= at)
		.sort(([, a], [, b]) => a.due - b.due);
}

/** What a cap counts for `endpoint`: its group when it has one, or itself. */
function unitOf(state: State, endpoint: string): string {
	const group = state.groups.get(endpoint);
	return group === undefined ? `e:${endpoint}` : `g:${group}`;
}

/** How many deliveries of `unit` pass `counted`. */
function countOf(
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
function claim(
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

/** The delivery, when `lease` is the one it holds. */
function leased(
	held: ReadonlyMap<string, Held>,
	id: string,
	lease: string,
): Held | null {
	const one = held.get(id);
	return one !== undefined && one.lease !== null && one.lease === lease
		? one
		: null;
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
function copyEvent(event: SendableEvent): SendableEvent {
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
