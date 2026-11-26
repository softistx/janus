# Wiring the queue to Redis

This page covers:
- passing the Redis queue to `webhooks()`, in every process;
- the prefix, and the connection options that matter;
- the caps per endpoint or per owner;
- what Redis must be configured with;
- what Redis holds, and how each method stays atomic;
- what a failure looks like.

How a queue is used — inserts, claims, leases, orphans — is
`@softistx/janus-webhooks`'s, in its
[queues guide](https://github.com/softistx/janus/blob/develop/packages/janus-webhooks/docs/guide/queues.md).

## In every process

`createRedisWebhookQueue(redis)` answers a `WebhookQueue`. Pass it to
`webhooks({ queue })` in **every process** of the application, over the same
Redis and with the same prefix: they then share the deliveries, and what one
leaves waiting — a retry, a request a crash cut short — another sends.

```ts
import { webhooks } from '@softistx/janus-webhooks';
import { createRedisWebhookQueue } from '@softistx/janus-webhooks-redis';
import { connectRedis } from '@softistx/redis';

const redis = await connectRedis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
	enableOfflineQueue: false,
});
const crmSecret = process.env.CRM_WEBHOOK_SECRET;
const searchSecret = process.env.SEARCH_WEBHOOK_SECRET;
if (!crmSecret || !searchSecret) throw new Error('a webhook secret is not set');

export const listener = webhooks({
	endpoints: [
		{ id: 'crm', url: 'https://crm.example.com/hooks/janus', secrets: [crmSecret] },
		{ id: 'search', url: 'https://search.example.com/hooks', secrets: [searchSecret], types: ['user.deleted'] },
	],
	queue: createRedisWebhookQueue(redis),
});
```

**Give each endpoint an `id`** from the start. The queue holds a delivery
under its endpoint's id, never its URL; without an `id`, the id is a hash of
the URL, and changing the URL leaves the deliveries waiting to an endpoint no
process knows — given up as `endpointRemoved` after `orphanGrace`.

## `createRedisWebhookQueue(redis, options?)`

```ts
function createRedisWebhookQueue(
	redis: RedisConnection, // what connectRedis returns
	options?: {
		prefix?: string; // 'janus:webhooks:' by default
		maxInFlight?: number; // the limits: see below
		maxPending?: number;
		groupOf?: (endpoint: string) => string;
		onRefused?: (refused: RefusedDelivery) => void | Promise<void>;
	},
): WebhookQueue;
```

It connects to nothing and creates nothing: the keys are made by the first
insert, and Redis needs no schema. `redis` is `@softistx/redis`'s connection,
whose client is Bun's `RedisClient`, so this runs on Bun.

`prefix` starts every key. Every process of one application passes the same;
two applications sharing one Redis — or the partitions of one, a region, a
customer's own deployment — each take their own, as do the tests of one
application:

```ts
createRedisWebhookQueue(redis, { prefix: 'clinic:webhooks:' });
```

It may share a Redis, and a connection, with `@softistx/janus-redis`: that one's
keys start with `janus:` and hold sessions and tokens; a session key never
starts with `janus:webhooks:`.

## Limits

`maxInFlight`, `maxPending`, `groupOf` and `onRefused` are
`@softistx/janus-webhooks`'s `WebhookQueueLimits`; its
[queues guide](https://github.com/softistx/janus/blob/develop/packages/janus-webhooks/docs/guide/queues.md#limits-per-endpoint-or-per-owner)
says what each does. All are optional, and a queue given none writes and
claims as before.

```ts
const queue = createRedisWebhookQueue(redis, {
	maxInFlight: 4, // at most 4 deliveries claimed per tenant, all processes together
	maxPending: 1_000, // at most 1000 deliveries held per tenant
	groupOf: (endpoint) => endpoint.split('.')[0] ?? endpoint, // 'acme.crm' → 'acme'
	onRefused: ({ event, endpoint, group }) =>
		console.warn(`webhook ${event.id} to ${endpoint} refused: ${group} is full`),
});
```

What is particular to Redis:

- **The counts are Redis's, so the caps hold across processes.** A claim
  counts an endpoint's deliveries under a lease that has not ended at the
  claim's `now`; an insert counts what the endpoint holds — both inside the
  script, so two processes never both take the last slot.
- **A cap that is not a whole number, 1 or more, is a `TypeError`** when the
  queue is made (`createRedisWebhookQueue: maxInFlight is a whole number of
  deliveries, 1 or more`), and so is a `groupOf` that answers anything but a
  non-empty string, at the insert and before any I/O.
- **`onRefused` runs in the process that inserted**, after the script
  answered. One that throws is a `JANUS_WEBHOOK_REPORT_FAILED` warning.
- **What it costs**: with `groupOf`, a claim and an insert read the group's
  endpoints that have deliveries — one `ZCARD` each. Keep a group to the
  endpoints of one owner, not thousands.
- **Size Redis from `maxPending`**: what waits is at most `maxPending`
  deliveries per endpoint or group, each about the size of its event. With
  `maxmemory-policy noeviction`, a cap reached refuses one endpoint's
  deliveries, with a report, long before a full Redis refuses everyone's.
- **Upgrade every process to 0.13.0 before passing a cap**: an earlier one
  claims and inserts without counting.

**A claim of every endpoint rotates.** With `endpoints` a function,
`webhooks()` claims the deliveries of every endpoint at once. The script
walks the endpoints in the order of their ids, starting after the endpoint
the last such claim began with — kept in `<prefix>cursor` — so the endpoint
whose id sorts first does not take every claim while it has a backlog. This
needs no option.

## The connection's options

`connectRedis(uri, options)` takes Bun's `RedisOptions`. One of them decides
how an outage looks to your users — because the listener **awaits the
insert**, so every flow that sends an event waits for Redis:

| `enableOfflineQueue` | While Redis is unreachable | What the flow sees |
| --- | --- | --- |
| `true`, Bun's default | Every command waits while the client reconnects, then fails | `signUp` waits about **31 s**, then succeeds; the event is reported as `JANUS_EVENT_FAILED` |
| `false` | Every command fails at once | `signUp` succeeds at once; the event is reported as `JANUS_EVENT_FAILED` |

Either way the flow is not failed: `janus` reports a listener that rejects
and answers. The claims fail too, and `@softistx/janus-webhooks` warns once per
outage with `JANUS_WEBHOOK_QUEUE_FAILED`; what waits in Redis is sent when it
answers again.

`connectRedis` shares one client per URI, and refuses a second connection to
the same URI with other options. If your application already connects to this
Redis, pass the same options everywhere, or give the queue a URI of its own,
for example another database number: `redis://localhost:6379/2`.

## What Redis must be configured with

| Setting | Why |
| --- | --- |
| `maxmemory-policy noeviction` | An evicted key is a delivery lost without a report. With `noeviction`, a full Redis refuses the insert with `OOM`, which is reported |
| AOF (`appendonly yes`, `appendfsync everysec`) or RDB snapshots | Without persistence, a restart of Redis loses every delivery waiting in it. With AOF `everysec`, a crash loses at most a second of inserts |
| A single Redis, or a primary with replicas — **not Cluster** | A script touches a delivery's key and its endpoint's, which may hash to different slots |
| Redis 7.0 or later, or Valkey | Tested on Redis 7.0, 7.4 and Valkey 7.2; the floor `@softistx/janus-redis` needs, so one Redis serves both |

A Redis user restricted by ACL needs `+@scripting` and the commands the
scripts run — `HSET`, `HGET`, `HGETALL`, `HINCRBY`, `EXISTS`, `DEL`, `ZADD`,
`ZREM`, `ZRANGEBYSCORE`, `ZREMRANGEBYSCORE`, `ZCARD`, `SADD`, `SREM`,
`SISMEMBER`, `SMEMBERS`, `HDEL`, `GET`, `SET` — on
the keys `~janus:webhooks:*`, or `~<your prefix>*`.

Of these, `GET` and `SET` (the `cursor` key) are needed only once an orphan
claim finds endpoints it does not know — always with `endpoints` as a function —
`ZREMRANGEBYSCORE` only with `maxInFlight`, and `HDEL` only with `groupOf`. A
queue with no limits and a static `endpoints` list needs none of the four.

## What Redis holds, and for how long

| Key | Holds |
| --- | --- |
| `<prefix>delivery:<event id>:<type>:<endpoint id>` | the delivery, as a hash: the event's fields — five for a user event (and `provider`, on a social event), `userId` and `userType` among them, and for a generic event its `data`, as JSON, in their place — the endpoint id, `attempts`, the claim's `lease`, and the last failure's `status` and `error` |
| `<prefix>due:<endpoint id>` | the endpoint's deliveries, as a sorted set scored by when each is due, or when its lease ends while claimed |
| `<prefix>endpoints` | the endpoint ids with deliveries waiting, as a set: what the orphan claim walks |
| `<prefix>cursor` | the endpoint the last claim of every endpoint began with, as a string: the next one starts after it. Written by the first such claim, and the one key that stays in an empty queue |
| `<prefix>leased:<endpoint id>` | with `maxInFlight` only: the endpoint's claimed deliveries, as a sorted set scored by when each lease ends |
| `<prefix>groups` | with `groupOf` only: each endpoint's group, as a hash, while the endpoint has deliveries |
| `<prefix>members:<group>` | with `groupOf` only: the group's endpoints that have deliveries, as a set |

**No URL and no secret is stored**: the queue holds the endpoint's id, and
the URL and secrets are read from the running configuration at each attempt.
No e-mail address and no session id either: `@softistx/janus-webhooks` drops the
`formerEmail` of a `user.emailChanged`, the `formerPhone` of a `user.phoneChanged`, and the `sessionId` of a
`user.newDeviceSignedIn`, before they reach the queue.
Dates are milliseconds since the epoch, passed in by `@softistx/janus-webhooks` —
never Redis's clock.

Nothing expires by itself: a delivery stays until it is delivered or given
up, and its keys go with its last delete — an empty queue holds nothing but
`<prefix>cursor`, one endpoint id.
What waits is bounded by what your endpoints refuse — at most eight attempts
over about 28 hours with the default schedule — and by `orphanGrace` for an
endpoint removed.

A claim reads each endpoint's sorted set from its earliest delivery, so it
costs the deliveries it claims, not the deliveries waiting.

## One Lua script per method

Redis runs nothing else while a script runs, so of twenty claims at once, no
two answer one delivery. Redis does not roll a script back when a command in
it fails half-way — a permission refused, a key of the wrong type — so **the
insert undoes its own writes** before it fails, and is all or none. The
others are not undone; what each leaves is in
[troubleshooting](../troubleshooting.md#store_failed-webhookqueuemethod-the-queue-could-not-answer).

The scripts are sent by SHA (`EVALSHA`), and in full only when Redis has
forgotten them after a restart, a failover or a `SCRIPT FLUSH`.

## What a failure looks like

The adapter defines **no error class**. A rejection is `@softistx/janus`'s
`StoreFailure`, with `operation` the method that failed — or, for an
argument the queue could not read back, a `TypeError` before anything is
sent:

| What happens | What you get |
| --- | --- |
| Redis is unreachable, the connection closed, a timeout | `webhookQueue.<method>: the queue could not answer`; `cause` is Bun's `RedisError` |
| Redis refuses a command: `NOPERM`, `OOM`, `READONLY` on a replica, `WRONGTYPE` | the same; `cause` carries Redis's reply. An insert refused half-way is undone first; the other scripts are not — see [troubleshooting](../troubleshooting.md#store_failed-webhookqueuemethod-the-queue-could-not-answer) |
| A key under the prefix this adapter did not write | `webhookQueue.<method>: a reply that is not … — a key under the prefix this adapter did not write`, with no `cause`: never read as nothing due |
| An Invalid Date, a `limit` that is not a whole number 0 or more, a `failed.status` that is not `null` or a whole number | a `TypeError` — `webhookQueue.<method>: <name> is a valid Date`, `… limit is a whole number of deliveries, 0 or more`, `… failed.status is null or a whole number` — before any I/O; `webhooks()` never passes one |

Nothing answers `[]` or `false` for an error: a claim that answered "nothing
due" during an outage would hold every delivery back without a word.
`@softistx/janus-webhooks` turns these into its warnings; the adapter writes
none of its own.
