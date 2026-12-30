# @softistx/janus-webhooks-redis

The Redis queue for [`@softistx/janus-webhooks`](https://github.com/softistx/janus/tree/develop/packages/janus-webhooks):
**deliveries wait in Redis**, on
[`@softistx/redis`](https://github.com/softistx/nxgt-data/blob/develop/packages/redis/README.md)'s connection,
shared by every process of your application. A retry waiting when a process
crashes, restarts or is redeployed is sent by the next one, and a request cut
short is sent again once its lease lapses.

It implements the `WebhookQueue` port, and passes the
`@softistx/janus-webhooks/conformance` suite against a real Redis, outages
included, on every CI run.

> **0.x.** A minor version may still change the surface; the changelog says how.

## Install

Public on npmjs:

```sh
bun add @softistx/janus-webhooks-redis @softistx/janus-webhooks @softistx/janus @softistx/redis
bun add zod                  # @softistx/redis's peer, zod 4, if your application has none
bun add -d typescript        # 6 or 7
```

Every peer is required:
- `@softistx/janus-webhooks`, whose port it implements;
- `@softistx/janus`, whose `UserEvent` it holds and whose `StoreFailure` it
  throws — a **peer**, never a dependency, so `instanceof StoreFailure` holds
  in your code;
- `@softistx/redis`, `>=0.14.0 <1`, whose connection wraps Bun's own `RedisClient`,
  so this runs on **Bun**;
- `typescript` 6 or 7.

The `@softistx/redis` floor is tested, not claimed: the package's specs and its
typecheck run on `@softistx/redis` 0.14.0 as well, in the Floors job, on every CI
run.

It needs **Redis 7.0 or later**, or Valkey — see
[what Redis must be configured with](docs/guide/wiring.md#what-redis-must-be-configured-with).
Its types resolve under `"moduleResolution": "bundler"` and `"nodenext"`.

## Usage

```ts
import { webhooks } from '@softistx/janus-webhooks';
import { createRedisWebhookQueue } from '@softistx/janus-webhooks-redis';
import { connectRedis } from '@softistx/redis';

const secret = process.env.CRM_WEBHOOK_SECRET; // whsec_…, from mintWebhookSecret()
if (!secret) throw new Error('CRM_WEBHOOK_SECRET is not set');

const redis = await connectRedis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
	enableOfflineQueue: false, // an outage fails the insert at once, not after 31 s
});

export const listener = webhooks({
	endpoints: [{ id: 'crm', url: 'https://crm.example.com/hooks/janus', secrets: [secret] }],
	queue: createRedisWebhookQueue(redis), // every process passes the same Redis and prefix
});

// janus({ …, events: listener })

process.on('SIGTERM', async () => {
	await listener.close(); // gives nothing up: what waits is sent by the next process
	process.exit(0);
});
```

Give each endpoint an `id` when you first pass a queue: it is what the queue
knows the endpoint by. [Wiring](docs/guide/wiring.md) covers the connection,
the prefix, and what Redis must be configured with.

## API

| Export | What it is |
| --- | --- |
| `createRedisWebhookQueue(redis, options?)` | Returns a `WebhookQueue`, for `webhooks({ queue })`. `redis` is what `connectRedis` returns. It connects to nothing and creates nothing: the keys are made by the first insert. |
| `RedisWebhookQueueOptions` | `{ prefix?, maxInFlight?, maxPending?, groupOf?, onRefused? }`. `prefix` is what every key starts with, `janus:webhooks:` by default. The four others are `@softistx/janus-webhooks`'s `WebhookQueueLimits`: the caps per endpoint, or per owner. Every process sharing deliveries passes the same ones. |

## Limits per endpoint, or per owner

One endpoint that answers slowly, or one tenant's burst, would otherwise hold
every request in flight and fill Redis. Cap what each may hold — per owner
when one owner has several endpoints:

```ts
import { createRedisWebhookQueue } from '@softistx/janus-webhooks-redis';

const queue = createRedisWebhookQueue(redis, {
	maxInFlight: 4, // requests in flight per owner, all processes together
	maxPending: 1_000, // deliveries held per owner; one more is refused
	groupOf: (endpoint) => endpoint.split('.')[0] ?? endpoint, // 'acme.crm' → 'acme'
	onRefused: ({ event, endpoint, group }) =>
		console.warn(`webhook ${event.id} to ${endpoint} refused: ${group} is full`),
});
```

All four are optional; without `groupOf` the caps count per endpoint. A
delivery refused by `maxPending` is **not queued** and never retried: it goes
to `onRefused`, or a `JANUS_WEBHOOK_REFUSED` warning. With or without a cap,
a claim of every endpoint — what `endpoints: (event) => …` makes — starts
from another endpoint in turn. [Wiring](docs/guide/wiring.md#limits) has what
each cap costs and stores.

## Several applications, one Redis

`prefix` starts every key (`janus:webhooks:` by default). Applications, or
partitions of one, sharing a Redis each take a prefix of their own — and every
process of one of them the same:

```ts
import { createRedisWebhookQueue } from '@softistx/janus-webhooks-redis';

const billing = createRedisWebhookQueue(redis, { prefix: 'billing:webhooks:' });
const orders = createRedisWebhookQueue(redis, { prefix: 'orders:webhooks:' });
```

## What Redis holds

Each delivery's event — a user event's fields, or a generic event's `data` as
JSON — and endpoint id, **never a URL or a secret** — with
[one Lua script per method](docs/guide/wiring.md#one-lua-script-per-method),
so no two claims answer one delivery.
[Wiring](docs/guide/wiring.md#what-redis-holds-and-for-how-long) has each key
and how long it stays.

## Traps

- **Hold the new event types back until every process sharing a queue is
  upgraded.** A delivery of `user.secondFactorEnabled` or
  `user.secondFactorDisabled`, written by 0.2.0, is `STORE_FAILED` (`a reply
  that is not … a user event type`) in a 0.1.x process that claims it — and
  so is one of `user.recoveryCodesRegenerated` or `user.recoveryCodeUsed`,
  written by 0.3.0, in a 0.2.x process, and one of `user.passwordChanged` or
  `user.emailChanged`, written by 0.4.0, in a 0.3.x process, and one of
  `user.newDeviceSignedIn`, written by 0.5.0, in a 0.4.x process, and one of
  `user.avatarChanged` or `user.avatarRemoved`, written by 0.6.0, in a 0.5.x
  process, and one of `user.socialLinked` or `user.socialUnlinked`, written by
  0.8.0, in a 0.7.x process, and one of `user.passkeyAdded`,
  `user.passkeyRemoved` or `user.passkeyCloneSuspected`, written by 0.10.0, in
  a 0.9.x process, and one of `user.apiKeyCreated` or `user.apiKeyRevoked`,
  written by 0.11.0, in a 0.10.x or earlier process, and one of
  `user.phoneVerified`, written by 0.14.0, in a 0.13.x or earlier process, and one of
  `user.phoneChanged`, written by 0.15.0, in a 0.14.x or earlier process, and
  `user.credentialsCopied`, written by the release that adds `copyCredentials`,
  in any earlier process — and that
  endpoint's claims fail
  there until every process is upgraded. Upgrade
  `@softistx/janus`, `@softistx/janus-webhooks` and `@softistx/janus-webhooks-redis`
  together — their peer ranges move as one — with each endpoint limited to
  the `types` the older processes know, and drop the limit once every
  process runs the new versions:

  ```ts
  webhooks({
  	queue,
  	endpoints: [{ id: 'crm', url, secrets: [secret], types: ['user.created', 'user.emailVerified', 'user.passwordReset', 'user.deleted'] }],
  });
  ```

  That list is for 0.1.x processes. When the oldest run 0.2.x, which read the
  second factor's events but not the recovery codes', add those two:

  ```ts
  types: ['user.created', 'user.emailVerified', 'user.passwordReset', 'user.secondFactorEnabled', 'user.secondFactorDisabled', 'user.deleted'],
  ```

  When the oldest run 0.3.x, which read the recovery codes' events but not
  the change events', add those two:

  ```ts
  types: ['user.created', 'user.emailVerified', 'user.passwordReset', 'user.secondFactorEnabled', 'user.secondFactorDisabled', 'user.recoveryCodesRegenerated', 'user.recoveryCodeUsed', 'user.deleted'],
  ```

  When the oldest run 0.4.x, which read the change events but not the new
  device's, add those two:

  ```ts
  types: ['user.created', 'user.emailVerified', 'user.passwordReset', 'user.passwordChanged', 'user.emailChanged', 'user.secondFactorEnabled', 'user.secondFactorDisabled', 'user.recoveryCodesRegenerated', 'user.recoveryCodeUsed', 'user.deleted'],
  ```

  The same holds for the passkey events: when the oldest run 0.9.x, leave
  `user.passkeyAdded`, `user.passkeyRemoved` and `user.passkeyCloneSuspected`
  out of the list until every process runs 0.10.0 or later, and
  `user.apiKeyCreated` and `user.apiKeyRevoked` until every process runs
  0.11.0 or later, and `user.credentialsCopied` until every process runs the
  release that adds it.

- **Send events of your own only once every process sharing a queue is
  upgraded** to 0.12.0 or later: an earlier process that claims a generic
  event's delivery cannot read it back (`STORE_FAILED`), and that endpoint's
  claims fail there until it is upgraded.
- **Pass a cap only once every process sharing the queue runs 0.13.0 or
  later.** An earlier process claims without counting, so `maxInFlight` is
  exceeded by what it claims, and it inserts past `maxPending`. Nothing
  breaks meanwhile: the caps hold again once it is upgraded.
- **A Redis user restricted by ACL needs new commands from 0.13.0 only
  where the configuration uses them.** None for a queue with no limits and a
  static `endpoints` list. `GET` and `SET` once an orphan claim finds
  endpoints it does not know: always with `endpoints` as a function, with a
  static list only after an endpoint was removed while it had deliveries.
  `ZREMRANGEBYSCORE` with `maxInFlight`, `HDEL` with `groupOf`. Grant them
  before upgrading: without `GET`, those claims fail with `STORE_FAILED`
  (`NOPERM`).
  [The list](docs/guide/wiring.md#what-redis-must-be-configured-with).
- **The caps are the queue's, in every process.** A process that passes
  another `maxInFlight`, or another `groupOf`, counts differently: pass the
  same options everywhere, as for `prefix`.
- **Eviction is data loss.** A Redis whose `maxmemory-policy` evicts keys
  drops deliveries without a word — no retry, no `onGivingUp`. Run this on a
  Redis with `noeviction`; a full one then refuses the insert with `OOM`,
  which `janus` reports as `JANUS_EVENT_FAILED`.
- **Persistence is what makes it durable.** Without RDB or AOF, restarting
  Redis loses every delivery waiting in it. Enable AOF (`appendfsync
  everysec` loses at most a second of inserts on a crash) or RDB snapshots.
- **Redis Cluster is not supported.** A script touches the keys of a
  delivery and of its endpoint, which may live in different slots. Use a
  single Redis, or a primary with replicas.
- **By default, an outage makes every flow wait 31 seconds.** The listener
  awaits the insert, and Bun's client queues commands while it reconnects.
  With `enableOfflineQueue: false` the insert fails at once, the flow goes
  on, and the event is reported as `JANUS_EVENT_FAILED`.
- **One prefix per application.** Two applications sharing a prefix share
  deliveries, and each gives up the other's endpoints as `endpointRemoved`
  after `orphanGrace` — or, with `endpoints` a function, at the delivery's
  next attempt.
- **A generic event's `data` is stored as JSON.** `insertDeliveries` refuses,
  with a `TypeError` and before anything is written, an `event.data` that is
  not a JSON object (`webhookQueue.insertDeliveries: event.data is a JSON object`).

## Documentation

- [Guides](docs/README.md): wiring the queue, the prefix, the caps per endpoint or per owner, what Redis must be configured with, what Redis holds and how each method stays atomic
- [Troubleshooting](docs/troubleshooting.md): look up the error message you see
- [Roadmap](docs/roadmap.md): what is next, and what is not planned
- [`@softistx/janus-webhooks`'s queues guide](https://github.com/softistx/janus/blob/develop/packages/janus-webhooks/docs/guide/queues.md): claims, leases, orphans, and what a queue must do

## Type safety, counted

Four plausible mistakes are refused by the compiler, each with a
`@ts-expect-error` case in `test/types/queue.ts`:
- a URL instead of a connection;
- Bun's client instead of the connection that holds it;
- the promise `connectRedis` answers, not awaited;
- a `prefix` that is not a string.

## Licence

MIT
