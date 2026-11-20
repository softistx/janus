import type { SendableEvent } from './event-types';
import { bodyFor, deliverable, type Target } from './request';
import { type EndpointResolver, resolveTargets } from './resolve';

/** What `redeliver` needs of the listener it belongs to. */
export interface RedeliverContext {
	readonly where: string;
	/** Whether the listener has a queue of the caller's. */
	readonly durable: boolean;
	readonly closed: () => boolean;
	readonly targets: readonly Target[];
	readonly resolve: EndpointResolver | null;
	/** Inserts one delivery per key, and answers how many were new. */
	readonly accept: (
		event: SendableEvent,
		keys: readonly string[],
	) => Promise<number>;
}

/**
 * Puts `given` back in the queue for one endpoint, due now: `true` when a
 * delivery was added, `false` when one for that event and endpoint waits.
 * A wiring mistake — no queue, closed, unknown or disabled endpoint — is a
 * `TypeError`.
 */
export async function redeliver(
	context: RedeliverContext,
	given: SendableEvent,
	endpointId: string,
): Promise<boolean> {
	const { where } = context;
	if (!context.durable) {
		throw new TypeError(
			`${where}: redeliver needs a queue — without one a delivery lives in this process's memory only`,
		);
	}
	if (context.closed()) {
		throw new TypeError(`${where}: redeliver after close(): closed`);
	}
	bodyFor(given, where);
	const event = deliverable<SendableEvent>(given);
	const candidates =
		context.resolve === null
			? context.targets
			: await resolveTargets(context.resolve, event, where);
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
	return (await context.accept(event, [target.key])) > 0;
}
