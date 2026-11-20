import { readWebhookQueueLimits, type WebhookQueueLimits } from './limits';
import {
	claim,
	copyEvent,
	countOf,
	type Held,
	type State,
} from './memory-claim';
import type { WebhookQueue } from './types';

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
		capsInFlight: caps.maxInFlight !== null,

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
