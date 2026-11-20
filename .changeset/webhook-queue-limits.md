---
'@softistx/janus-webhooks': minor
'@softistx/janus-webhooks-redis': minor
---

A queue takes limits, so one endpoint — or one owner of several — neither holds every request in flight nor fills the queue: `createMemoryWebhookQueue({ maxInFlight, maxPending, groupOf, onRefused })` and `createRedisWebhookQueue(redis, { … })`. `maxInFlight` caps the deliveries of one endpoint claimed at once, across every process; `maxPending` caps what the queue holds for it, and an insert past it is refused — not queued, reported to `onRefused` or as a `JANUS_WEBHOOK_REFUSED` warning (an `onRefused` that throws is a `JANUS_WEBHOOK_REPORT_FAILED` warning); `groupOf` counts both per group of endpoints. All are optional, and a queue given none inserts as before.

Fixed: with `endpoints` a function, a claim did not start from a rotating endpoint as the guide said — the Redis queue drained the endpoint whose id sorts first. Each such claim now starts after the endpoint the last one began with (the Redis queue keeps it in `<prefix>cursor`). With a `queue`, the pump also claims again when a request ends after a claim that answered fewer deliveries than it asked for, so a capped endpoint's next delivery does not wait for the poll.

For a queue adapter: `WebhookQueueLimits`, `RefusedDelivery`, `CheckedWebhookQueueLimits` and `readWebhookQueueLimits()` are exported, and `@softistx/janus-webhooks/conformance` gains the opt-in `describeWebhookQueueLimits()`, `runWebhookQueueLimitCase()` and `webhookQueueLimitCases`; the `WebhookQueue` port and `describeWebhookQueues()` are unchanged. Upgrade every process sharing a Redis queue before passing a cap. A Redis user restricted by ACL must be granted `GET`, `SET`, `ZREMRANGEBYSCORE` and `HDEL` before the upgrade; the queue also writes `<prefix>cursor`, `<prefix>leased:<endpoint>`, `<prefix>groups` and `<prefix>members:<group>`.
