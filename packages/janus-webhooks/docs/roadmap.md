# Roadmap

Where `@softistx/janus-webhooks` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

Nothing yet.

## Next

Nothing yet.

## Later

- **A rate limit per endpoint** — at most so many requests per second to
  each endpoint, so a burst of events does not flood a receiver.

## Not planned

- **Following redirects** — a request succeeds on a `2xx` and nothing else;
  a redirect counts as a failure and is retried at the same URL. Point the
  endpoint at its final address.

## Shipped

- **`user.credentialsCopied`** (next minor) — the event `copyCredentials` of `@softistx/janus` sends is known to `types`, `webhooks()` and `verifyWebhook`, and posted with the user only: the report (`credentials`) and `partial` stay in the sender's process.
- **Insert-only mode and `redeliver`** (next minor) — `webhooks({ queue, deliver: false })` inserts and sends nothing, for an API process beside a worker that passes the same queue and endpoints; `redeliver(event, endpointId)` puts a stored event back for one endpoint with the same `webhook-id`. The queues guide shows a guarded `fetch` with DNS pinning. [#965](https://github.com/softistx/janus/issues/965)
- **Limits per endpoint, or per owner** (0.15.0) — a queue takes `maxInFlight` (requests in flight for one endpoint, across processes) and `maxPending` (deliveries held for one endpoint; one more is refused and reported to `onRefused`), counted per owner with `groupOf`. With `endpoints` a function, each claim now starts from another endpoint in turn, so one backlog no longer takes every claim. [#974](https://github.com/softistx/janus/issues/974)
- **`verifyStandardWebhook`** (0.14.0) — the receiving side for any Standard Webhooks sender: `{ id, timestamp, payload }` or `null`, with `whsec_` secrets, rotation, a constant-time compare and a replay window in milliseconds. [#966](https://github.com/softistx/janus/issues/966)
- **Events of any type, endpoints per event, `onAttempt`** (0.13.0) — `webhooks<WebhookEvent>()` sends events of your own, `{ id, type, occurredAt, data }`, posted as `{ type, timestamp, data }`; an endpoint's `types` may name any event type. `endpoints` may be a function `(event) => endpoints`, called at send time and at every attempt, so one queue serves many tenants and a rotated secret or a disabled endpoint is honoured by a retry. `onAttempt` reports each request, to log it, meter it or disable an endpoint after repeated failures. [#893](https://github.com/softistx/janus/issues/893)
- **API key events** (0.12.0) — `user.apiKeyCreated` and `user.apiKeyRevoked` are posted, and known to `types`, `verifyWebhook` and the queue conformance cases.

Newest first; from the first release on, the package's CHANGELOG holds every one.

- **Social login** — 0.10.0. The `user.socialLinked` and `user.socialUnlinked` events a webhook can subscribe to, posted with their `provider` and never the provider's account id or e-mail. [#359](https://github.com/softistx/janus/issues/359)
- **Moved to `@softistx` on GitHub Packages** (0.9.0) — formerly
  the `@nxgt` scope on npm; same names under the new scope.

- **A sign-in from a new device, v0.7.0** — `user.newDeviceSignedIn`, from
  `@softistx/janus` 0.17, is signed, posted and verified like the other ten, and
  an endpoint's `types` may name it. It is posted without its `sessionId`:
  no session id reaches an endpoint, a queue or an `onGivingUp` report.
  Upgrade the receivers first: one on 0.6.x answers `null` for the type.

- **The change events, v0.6.0** — `user.passwordChanged` and
  `user.emailChanged`, from `@softistx/janus` 0.14, are signed, posted and
  verified like the other eight, and an endpoint's `types` may name them.
  `user.emailChanged` is posted without its `formerEmail`: no address reaches
  an endpoint, a queue or an `onGivingUp` report.

- **The recovery codes' events, v0.4.0** — `user.recoveryCodesRegenerated`
  and `user.recoveryCodeUsed`, from `@softistx/janus` 0.10, are signed, posted
  and verified like the other six, and an endpoint's `types` may name them.
- **Secrets held to the specification's range, v0.4.0** — a `whsec_` secret
  of more than 64 bytes is refused as wiring, as one of fewer than 24 already
  is, so a secret is accepted exactly when the Standard Webhooks
  specification allows it.
- **The second factor's events, v0.3.0** — `user.secondFactorEnabled` and
  `user.secondFactorDisabled`, from `@softistx/janus` 0.9, are signed, posted
  and verified like the other four, and an endpoint's `types` may name them.
- **A Redis-backed queue, `@softistx/janus-webhooks-redis` v0.1.0** — a package
  of its own: `createRedisWebhookQueue(redis)`, a durable `WebhookQueue` to
  pass as `webhooks({ queue })`, shared by every process of the application,
  so a retry waiting when one process crashes or restarts is sent by the
  next.
- **A durable queue for deliveries** — every delivery goes through a
  `WebhookQueue`, and one passed as `webhooks({ queue })` outlives the
  process: a retry failed by one process is sent by the next, and a request
  cut short by a crash is sent again once its lease lapses. The port, its
  memory reference `createMemoryWebhookQueue()`, and the conformance suite
  `@softistx/janus-webhooks/conformance` an adapter runs — v0.2.0.
- **The first release, v0.1.0** — `webhooks({ endpoints })`, the listener
  `janus({ events })` takes: each `@softistx/janus` user event signed by the
  Standard Webhooks specification (HMAC-SHA256, `webhook-id`,
  `webhook-timestamp` and `webhook-signature` headers) and posted to your
  endpoints, retried with backoff in memory when a request fails. Secrets
  rotate by listing the new one beside the old, and `mintWebhookSecret()`
  makes a new `whsec_` secret. A delivery given up — out of retries, or cut
  short by `close()` — goes to your `onGivingUp`, or is a `JANUS_WEBHOOK_GAVE_UP` warning without one — never
  dropped in silence. On the receiving side, `verifyWebhook` answers the
  event a request carries, or `null` when it is not one your secrets signed.
