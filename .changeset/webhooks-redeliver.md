---
"@softistx/janus-webhooks": minor
---

Add an insert-only mode, `webhooks({ queue, deliver: false })`, for an API process whose deliveries a separate worker sends: the listener inserts into the queue and starts no pump, poll, sweeper or timer; a worker process passes the same `queue` and endpoints and leaves `deliver` out. Add `listener.redeliver(event, endpointId)`: it puts a stored event back in the queue for one endpoint, due now, keeping its id (the `webhook-id`), and answers `true` when it added a delivery or `false` when one for that event and endpoint still waits; an unknown or disabled endpoint, a call after `close()` and a call without a `queue` are a `TypeError`. The queues guide now shows a guarded `fetch` (SSRF protection with DNS pinning) passed as `fetch`. [#965](https://github.com/softistx/nxgt-janus/issues/965)
