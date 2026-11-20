/**
 * `@softistx/janus-webhooks` — `@softistx/janus` user events, delivered as signed
 * webhooks.
 *
 * - `webhooks({ endpoints })` — the listener `janus({ events })` takes: it
 *   signs each event by the Standard Webhooks specification and posts it,
 *   retrying on failure, and reports each delivery it gives up;
 * - `verifyWebhook({ secrets, headers, body })` — the receiving side: the
 *   event a request carries, or `null` when it is not one the secrets signed;
 * - `verifyStandardWebhook({ secrets, headers, body })` — the same check for
 *   any Standard Webhooks sender: `{ id, timestamp, payload }`, or `null`;
 * - `mintWebhookSecret()` — a new `whsec_` secret for an endpoint;
 * - `WebhookQueue` — the port a durable queue implements, so a delivery
 *   waiting for a retry outlives the process; `createMemoryWebhookQueue()`
 *   is its reference, and `@softistx/janus-webhooks/conformance` its suite;
 * - `WebhookQueueLimits` — the caps a queue keeps per endpoint, or per group
 *   of them: `maxInFlight`, `maxPending`, `groupOf`, `onRefused`.
 */

export {
	type Attempt,
	type Delivery,
	type EndpointResolver,
	type Failure,
	type GivingUp,
	type WebhookEndpoint,
	type Webhooks,
	type WebhooksOptions,
	webhooks,
} from './deliver';
export type { SendableEvent, WebhookEvent } from './event-types';
export {
	type HeadersLike,
	type VerifyOptions,
	verifyWebhook,
	type WebhookBody,
} from './payload';
export {
	type CheckedWebhookQueueLimits,
	type RefusedDelivery,
	readWebhookQueueLimits,
	type WebhookQueueLimits,
} from './queue/limits';
export { createMemoryWebhookQueue } from './queue/memory';
export type { QueuedDelivery, WebhookQueue } from './queue/types';
export { mintWebhookSecret } from './signature';
export {
	type StandardWebhook,
	type VerifyStandardWebhookOptions,
	verifyStandardWebhook,
} from './standard';
