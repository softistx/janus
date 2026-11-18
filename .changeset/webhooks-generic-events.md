---
'@softistx/janus-webhooks': minor
'@softistx/janus-webhooks-redis': minor
---

Webhooks for events of any type, endpoints resolved per event, and an `onAttempt` hook. Fixes [#893](https://github.com/softistx/nxgt-janus/issues/893).

- `webhooks<WebhookEvent>()` sends `{ id, type, occurredAt, data }` events of any type, posted as `{ type, timestamp, data }` with the event id as `webhook-id`. The type parameter defaults to `UserEvent`, so existing code is unchanged. An endpoint's `types` may name any event type.
- `endpoints` may be a function `(event) => endpoints`, called when the event is sent and again at each attempt, so one queue serves many tenants and a rotated secret or a `disabled` endpoint is honoured by a retry. A delivery whose endpoint is gone or disabled is given up as `endpointRemoved`.
- `onAttempt({ event, url, endpoint, attempt, status, error, durationMs, delivered, willRetry })` runs after each request; a hook that throws changes nothing.
- `janus-webhooks-redis` stores the data of a generic event, and its `prefix` option lets several applications share one Redis. The queue port and its conformance suite (a new `queue.genericEvent` case) carry the generic event shape.
- Two small widenings to know: an endpoint's `types` is no longer checked against the user event types (any non-empty names are accepted, so a typo in a user event type is not refused at wiring), and `QueuedDelivery.event` is now `SendableEvent` (a `UserEvent` or a `WebhookEvent`), so code reading `.event.userId` from `claimDeliveries` narrows first.
