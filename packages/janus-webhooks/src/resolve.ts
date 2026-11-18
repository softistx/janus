import type { SendableEvent } from './event-types';
import { type Target, targetOf, type WebhookEndpoint } from './request';

/** What `endpoints(event)` may answer: the endpoints, now or later. */
export type EndpointResolver<E extends SendableEvent = SendableEvent> = (
	event: E,
) =>
	| readonly WebhookEndpoint<E['type']>[]
	| Promise<readonly WebhookEndpoint<E['type']>[]>;

/**
 * The endpoints the resolver returns for one event, each checked as a
 * static one is — and each with an `id` of its own, since the queue knows an
 * endpoint by nothing else. A `TypeError` when the answer is not that: a
 * wrong tenant record is the application's to see, never a retry's.
 */
export async function resolveTargets(
	resolve: EndpointResolver,
	event: SendableEvent,
	where: string,
): Promise<Target[]> {
	const list: unknown = await resolve(event);
	if (!Array.isArray(list)) {
		throw new TypeError(
			`${where}: endpoints(event) returns a list of endpoints`,
		);
	}
	const targets = list.map((endpoint: WebhookEndpoint<string>) =>
		targetOf(endpoint, where, () => {
			throw new TypeError(
				`${where}: an endpoint that endpoints(event) returns needs an id`,
			);
		}),
	);
	const ids = new Set(targets.map((one) => one.key));
	if (ids.size !== targets.length) {
		throw new TypeError(
			`${where}: endpoints(event) returned two endpoints with one id`,
		);
	}
	return targets;
}
