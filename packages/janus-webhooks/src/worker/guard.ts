import type { Settings } from '../options';
import type {
	QueuedDelivery,
	WebhookQueue,
	WebhookQueueMethod,
} from '../queue/types';

export type Guard = ReturnType<typeof guardOf>;

/**
 * Calls the queue, turning a failure into `null` and a warning — **one per
 * outage**, not one per call: the pump retries, and a warning each time
 * would bury the first. The next answer ends the outage.
 */
export function guardOf() {
	let down = false;
	return {
		async call<T>(
			operation: WebhookQueueMethod,
			run: () => Promise<T>,
		): Promise<T | null> {
			try {
				const answer = await run();
				down = false;
				return answer;
			} catch (failure) {
				if (!down) {
					down = true;
					process.emitWarning(
						`webhooks: the queue failed on ${operation}: ${nameOf(failure)} — deliveries wait in it until it answers again`,
						{ code: 'JANUS_WEBHOOK_QUEUE_FAILED' },
					);
				}
				return null;
			}
		},
	};
}

/** A claim's answer through the guard — and anything but a list is a failure. */
export function claimed(
	guard: Guard,
	operation: 'claimDeliveries' | 'claimOrphanedDeliveries',
	claim: () => Promise<readonly QueuedDelivery[]>,
): Promise<readonly QueuedDelivery[] | null> {
	return guard.call(operation, async () => {
		const answer = await claim();
		if (!Array.isArray(answer)) {
			throw new TypeError('the queue answered a claim with no list');
		}
		return answer;
	});
}

/** What a warning may say of a failure: its name, never its message. */
export function nameOf(failure: unknown): string {
	return failure instanceof Error ? failure.name : typeof failure;
}

/**
 * What is due at `now`, claimed through the guard. With a static list, the
 * deliveries of its endpoints, in the order given. With `endpoints(event)`,
 * the endpoints are not known up front: it takes every delivery due, which is
 * what a claim for the endpoints **not** in an empty list is.
 */
export function claimDue(
	guard: Guard,
	queue: WebhookQueue,
	settings: Settings,
	keys: readonly string[],
	now: Date,
	leaseUntil: Date,
	limit: number,
): Promise<readonly QueuedDelivery[] | null> {
	return settings.resolve === null
		? claimed(guard, 'claimDeliveries', () =>
				queue.claimDeliveries(keys, now, leaseUntil, limit),
			)
		: claimed(guard, 'claimOrphanedDeliveries', () =>
				queue.claimOrphanedDeliveries([], now, leaseUntil, limit),
			);
}
