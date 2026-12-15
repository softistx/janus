# Roadmap

Where `@softistx/janus-webhooks-redis` is heading. It shows a direction, not a
commitment: there are no dates here, and the only number is the version
something shipped in.

## Now

Nothing yet.

## Next

Nothing yet.

## Later

Nothing yet.

## Not planned

- **Redis Cluster.** A script touches a delivery's key and its endpoint's,
  which may live in different slots.
- **Expiring deliveries in Redis.** A delivery stays until it is delivered or
  given up: an expiry would drop it without a report, which is what the
  queue exists to prevent.
- **Clients other than Bun's.** `@softistx/redis`'s connection is Bun's
  `RedisClient`, so this runs on Bun.
- **Error classes of its own.** The adapter throws `@softistx/janus`'s
  `StoreFailure`, which is why `@softistx/janus` is a required peer and never a
  dependency.

## Shipped

- **`user.credentialsCopied`** (next minor) — reads back deliveries of the event `copyCredentials` sends; upgrade every process sharing a queue before the first one is sent.
- **Limits per endpoint, or per owner** (0.13.0) — `createRedisWebhookQueue(redis, { maxInFlight, maxPending, groupOf, onRefused })`: one endpoint, or one owner of several, neither holds every request in flight nor fills the queue, across every process. A claim of every endpoint now starts from another one in turn instead of draining the endpoint whose id sorts first. Upgrade every process sharing a queue before passing a cap. [#974](https://github.com/softistx/janus/issues/974)
- **Generic events persisted** (0.12.0) — a delivery of an event of any type, with its `data` as JSON, is written and read back like a user event's, for `@softistx/janus-webhooks` 0.13.0's `webhooks<WebhookEvent>()`; `prefix` lets several applications share one Redis. Upgrade every process sharing a queue before the first one is sent. [#893](https://github.com/softistx/janus/issues/893)
- **API key events** (0.11.0) — reads back `user.apiKeyCreated` and `user.apiKeyRevoked` deliveries; upgrade every process before the first one is sent.

Newest first; from the first release on, the package's CHANGELOG holds every one.

- **Moved to `@softistx` on GitHub Packages** (0.7.0) — formerly
  the `@nxgt` scope on npm; same names under the new scope.

- **A sign-in from a new device, v0.5.0** — a delivery of
  `user.newDeviceSignedIn`, from `@softistx/janus` 0.17, is written and read
  back like the other ten. No session id is stored: `@softistx/janus-webhooks`
  drops the event's `sessionId` before the queue. A 0.4.x process sharing
  the queue cannot read one back: upgrade every process, with each
  endpoint's `types` limited meanwhile.

- **The change events, v0.4.0** — a delivery of `user.passwordChanged` or
  `user.emailChanged`, from `@softistx/janus` 0.14, is written and read back like
  the other eight. No address is stored: `@softistx/janus-webhooks` drops an
  e-mail change's `formerEmail` before the queue.

- **The recovery codes' events, v0.3.0** — a delivery of
  `user.recoveryCodesRegenerated` or `user.recoveryCodeUsed`, from
  `@softistx/janus` 0.10, is written and read back like the other six.
- **The second factor's events, v0.2.0** — a delivery of
  `user.secondFactorEnabled` or `user.secondFactorDisabled`, from
  `@softistx/janus` 0.9, is written and read back like the other four.
- **The first release, v0.1.0.** The Redis queue for `@softistx/janus-webhooks`: every
  method one Lua script, claims atomic across processes, an insert all or
  none, and the `@softistx/janus-webhooks/conformance` suite passed against Redis
  7.4 with the server's own faults.
