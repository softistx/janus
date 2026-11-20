# Queues

This page is for deliveries that must outlive the process that failed them:
passing `webhooks()` a `queue`, what the queue promises, and writing and
testing an adapter of the `WebhookQueue` port. The words — queue, claim,
lease, endpoint id, orphan — are defined in [the index](../README.md#words).

A durable queue is an adapter of the port. One is published:
[`@softistx/janus-webhooks-redis`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus-webhooks-redis),
whose `createRedisWebhookQueue(redis)` keeps the deliveries in Redis. For another database,
[write an adapter](#writing-an-adapter).

```ts
import { janus } from '@softistx/janus';
import { webhooks, type WebhookQueue } from '@softistx/janus-webhooks';

declare const queue: WebhookQueue; // one every process of the application shares — for example, createRedisWebhookQueue(redis)
declare const options: Omit<Parameters<typeof janus>[0], 'events'>; // your janus() options
const crmSecret = process.env.CRM_WEBHOOK_SECRET;
if (!crmSecret) throw new Error('CRM_WEBHOOK_SECRET is not set');

const listener = webhooks({
	endpoints: [{ id: 'crm', url: 'https://crm.example.com/hooks/janus', secrets: [crmSecret] }],
	queue,
});

const auth = janus({ ...options, events: listener });
process.on('SIGTERM', () => listener.close()); // gives nothing up: the next process sends what waits
```

## Why a queue

Every delivery goes through a queue. Without a `queue` option it is one in
the process's memory — `createMemoryWebhookQueue()` — and a crash, or an
exit without `close()`, loses what waits in it: a retry due in five hours
dies with the process. With a `queue` every process shares, a retry failed
by one process is sent by whichever process claims it when it falls due.

| | Without a `queue` | With a `queue` |
| --- | --- | --- |
| Where a retry waits | this process's memory | the queue |
| A crash | loses every retry waiting | loses nothing: a request cut short is sent again once its lease lapses |
| The listener | answers `undefined`; the insert cannot fail | answers the insert, a `Promise`; `janus` awaits it |
| An insert that fails | — | rejects: `janus` warns `JANUS_EVENT_FAILED`, with the event's id |
| `close()` | gives up what waits, as `closed` | gives nothing up |
| Endpoint id when there is no `id` | the position in `endpoints` | a hash of the URL |

**Delivery is at least once.** A receiver may see a delivery twice: a
process that dies mid-request, a lease that lapses while a request is still
running, a report made just before a crash. Receivers deduplicate on the
`webhook-id` header — the event's id — as they already must for a retry:
see [handling each event once](receiving.md#handling-each-event-once).

## How deliveries move

1. **Insert.** The listener inserts one delivery per endpoint whose `types`
   take the event, due now, and awaits that insert — never the request. An
   event no endpoint takes inserts nothing. Its
   id is `` `${event.id}:${event.type}:${endpoint}` ``, so inserting the
   same event twice keeps one.
2. **Claim.** One pump per process claims what is due, up to the
   `concurrency` requests it may have in flight, walking the endpoints from a
   rotating start so one backlog does not take every claim — with `endpoints`
   a function too, where the queue itself rotates. A rotating start shares
   the claims, not the requests in flight: an endpoint that answers slowly
   still ends up holding them, unless the queue is given
   [`maxInFlight`](#limits-per-endpoint-or-per-owner). A claim counts an
   attempt and hides the delivery until its **lease** ends: `timeout` plus 30
   seconds by default, so no other process claims a request still running.
3. **Send.** The delivery's endpoint id is looked up in the running
   configuration, the body is signed with the secrets configured **now**,
   and posted.
4. **Then**: a `2xx` deletes it; a failure with a retry left schedules it,
   due after the delay, and releases the lease; a failure with none left is
   given up — the lease extended, reported, then deleted.

The pump is woken by an insert, by a timer this process sets for its own
retries, and by a **poll** of the queue — every `poll` (`'1s'`, give or take
a fifth) — which picks up retries other processes scheduled and leases that
lapsed. Before `onGivingUp` runs, the lease is extended — the attempt may
have spent most of it — then every third of it while it runs; when the
extension answers `false`, another claim holds the delivery and nothing is
reported.

**With `endpoints` a function, nothing is an orphan.** The endpoint is looked
up again at each attempt, and one the function no longer returns, or returns
`disabled`, is given up there as `endpointRemoved` at once, with `delivery.url`
`null` — no `orphanGrace`, and no orphan sweep runs. See
[multi-tenant](multi-tenant.md). With a static list: a delivery that waits
for an endpoint id no configuration has — the endpoint
was removed, or its URL changed without an `id` — is an **orphan**. Once it
has been due for `orphanGrace` (`'24h'`), a process gives it up as
`endpointRemoved`, with `delivery.url` `null`: the queue never held the URL.
The grace lets a rolling deploy add or remove an endpoint without one version
giving up the other's deliveries.

When the queue fails, a `JANUS_WEBHOOK_QUEUE_FAILED` warning says so — once
per outage — and the pump backs off, doubling from `poll` up to 30 seconds.
Deliveries wait in the queue meanwhile. A write that fails after a request —
a retry, a delete — leaves the lease to lapse, and the delivery is sent again.
A claim that answers no list counts as a failure too. A delivery whose event
cannot be written as a body — an adapter that answers a broken `occurredAt` —
is counted as a failed attempt, with a warning, and given up once the
schedule runs out, instead of looping.

## Insert here, send elsewhere

With a durable `queue`, an API process may only insert, and a separate worker
process send. Pass `deliver: false` to the first: its listener and
`redeliver` put deliveries in the queue and it starts no pump, poll, sweeper
or timer, so it never makes a request. The worker passes the same `queue`
and endpoints and leaves `deliver` out: it claims what is due, sends it,
retries it and gives up what runs out, and it is never called as a listener.
`deliver: false` without a `queue` is a `TypeError`.

```ts
import { webhooks, type WebhookQueue } from '@softistx/janus-webhooks';

declare const queue: WebhookQueue; // shared, durable: for example createRedisWebhookQueue(redis)
declare const endpoints: Parameters<typeof webhooks>[0]['endpoints'];

// The API process: inserts only.
export const outbox = webhooks({ endpoints, queue, deliver: false });

// The worker process: sends what the queue holds.
export const worker = webhooks({ endpoints, queue, onGivingUp: (delivery, why) => console.warn(delivery.endpoint, why) });
```

`onGivingUp`, `onAttempt`, `retries`, `timeout` and the other delivery
options belong to the worker. Keep `endpoints` identical in both: a worker
whose endpoints lack an id the API inserted gives that delivery up as
`endpointRemoved` after `orphanGrace`. To resend a stored event to one
endpoint, call `redeliver(event, endpointId)` in either process.

### A guarded `fetch`

Endpoint URLs that come from users need protection against requests to
private addresses (SSRF). `webhooks()` only checks that a URL is `https://`
(or `http://` to localhost), so pass a `fetch` that refuses private,
loopback and link-local addresses **at each attempt**, and connects to the
address it checked, not to a second lookup the DNS could answer
differently (DNS rebinding). With Node and `undici`:

```ts
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { Agent, fetch as undiciFetch } from 'undici';
import { webhooks, type WebhookQueue } from '@softistx/janus-webhooks';

declare const queue: WebhookQueue;
declare const endpoints: Parameters<typeof webhooks>[0]['endpoints'];

const blocked = new BlockList();
for (const [net, prefix] of [
	['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
	['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16],
] as const) blocked.addSubnet(net, prefix, 'ipv4');
for (const [net, prefix] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10]] as const) {
	blocked.addSubnet(net, prefix, 'ipv6');
}

// The agent connects to the address it resolved and checked: one lookup.
const agent = new Agent({
	connect: {
		lookup: (hostname, options, callback) => {
			lookup(hostname, { all: true }).then(
				(found) => {
					const refused = found.find(({ address, family }) => blocked.check(address, family === 6 ? 'ipv6' : 'ipv4'));
					if (refused || found.length === 0) return callback(new Error(`refused address for ${hostname}`), []);
					if (options.all) return callback(null, found);
					callback(null, found[0].address, found[0].family);
				},
				(failure) => callback(failure, []),
			);
		},
	},
});

const guardedFetch = ((input: string, init?: RequestInit) =>
	undiciFetch(input, { ...(init as object), dispatcher: agent })) as unknown as typeof fetch;

const listener = webhooks({ endpoints, queue, fetch: guardedFetch });
```

This guard is checked on Node 24 with `undici` 7; under Bun the `undici` agent's `lookup` is not applied, so use Bun's own network controls there.

A refused address is a failed attempt like any network error: it is retried
on the schedule and then given up, reported to `onGivingUp`. Also refuse the
URL when it is saved (with `isIP` and the same list for a literal address),
so the user hears of it at once; the guarded `fetch` is the check that
cannot be skipped. IPv4-mapped IPv6 addresses (`::ffff:10.0.0.1`) need an
entry of their own in the list. Redirects are never followed, so a
redirect cannot reach a private address.

## Choosing the options

```ts
webhooks({
	endpoints,
	queue,
	concurrency: 64, // requests in flight per process, all endpoints together
	timeout: '10s', // per request
	lease: '40s', // ≥ timeout + 1s: how long a claimed delivery is hidden
	poll: '1s', // how often the queue is asked for what others left due
	orphanGrace: '24h', // how long a delivery to an unknown endpoint waits
});
```

- **`lease`** must be at least `timeout` plus a second — the margin extends
  the lease before a failure is reported — and should leave room for clock skew
  between the processes: the time a lease is compared against is each
  process's own. Keep the processes on NTP.
- **`poll`** is one call to the queue per second per process. Raise it to
  spare the queue; a retry of another process's is then picked up that much
  later.
- **`orphanGrace`** should exceed the longest a deploy takes to roll out.

## Limits per endpoint, or per owner

A queue takes caps, so that one endpoint — in a sender of several tenants,
one tenant — neither holds every request in flight nor fills the queue. They
are the queue's options, not `webhooks()`'s: **every process sharing the
queue passes the same ones**.

```ts
import { createMemoryWebhookQueue, webhooks } from '@softistx/janus-webhooks';

const queue = createMemoryWebhookQueue({
	maxInFlight: 4, // at most 4 requests in flight per owner — across processes, with a shared queue
	maxPending: 1_000, // at most 1000 deliveries held per owner
	groupOf: (endpoint) => endpoint.split('.')[0] ?? endpoint, // 'acme.crm' → 'acme'
	onRefused: ({ event, endpoint, group }) =>
		console.warn(`webhook ${event.id} to ${endpoint} refused: ${group} is full`),
});

const listener = webhooks({ endpoints: (event) => endpointsOf(event), queue, concurrency: 64 });
```

`createRedisWebhookQueue(redis, { maxInFlight, maxPending, groupOf, onRefused })`
takes the same four. All are optional, and a queue given none claims and
inserts as it always did.

| Option | What it does |
| --- | --- |
| `maxInFlight` | The most deliveries of one endpoint claimed at once, across every process: a claim skips an endpoint that has this many under a lease that has not ended, and takes the others'. A slot is freed by a delivery, a retry scheduled, a giving up — or a lease that lapses |
| `maxPending` | The most deliveries of one endpoint the queue holds — waiting, claimed, or waiting for a retry. An insert past it is **refused**: not queued, reported to `onRefused`, and not counted in what the insert answers. The same event's deliveries to other endpoints are inserted |
| `groupOf(endpoint)` | The endpoint's group, a non-empty string — its owner. With it, both caps count **per group**: a tenant with twenty endpoints gets one share, not twenty. It is called at each insert, before any I/O, and must answer the same group for the same endpoint in every process |
| `onRefused(refused)` | Called once per delivery refused, in the process that inserted, with `{ event, endpoint, group, maxPending }`. Without it each is a `JANUS_WEBHOOK_REFUSED` warning — never silence |

What to know before turning them on:

- **A refused delivery is gone.** It was never queued: nothing retries it and
  `onGivingUp` does not report it. `onRefused` is where you record it, tell
  the tenant, or disable the endpoint. Size `maxPending` well above what a
  healthy endpoint ever holds: with the default schedule a delivery to a dead
  endpoint waits about 28 hours, so a dead endpoint holds a day of its
  events.
- **`maxInFlight` holds across processes, `concurrency` per process.** Four
  processes with `concurrency: 64` and `maxInFlight: 4` make at most 256
  requests at once, 4 of them to one owner.
- **A capped endpoint's next delivery is claimed when one of its requests
  ends**, not at the next poll: with a `queue`, the pump claims again each
  time a request ends after a claim that answered fewer than it asked for,
  and only for a queue built with `maxInFlight` (it says so through
  `capsInFlight`); a queue without the cap is claimed as it always was.
- **Groups are read when a delivery is inserted.** An endpoint whose
  deliveries were inserted before `groupOf` was passed is counted alone until
  its next insert, and changing what `groupOf` answers for an endpoint moves
  it at its next insert.
- **An endpoint of a static list is capped too**: the caps are the queue's,
  whatever `endpoints` is.

## The port

```ts
interface QueuedDelivery {
	readonly id: string; // `${event.id}:${event.type}:${endpoint}`
	readonly event: SendableEvent; // a UserEvent, or a WebhookEvent: the one with a `data`
	readonly endpoint: string; // the endpoint's id — never its URL
	readonly attempts: number; // the claims so far, this one included
	readonly failed: Failure | null; // what the last failed attempt got
	readonly lease: string; // this claim's token
}

interface WebhookQueue {
	insertDeliveries(event: SendableEvent, endpoints: readonly string[], dueAt: Date): Promise<number>;
	claimDeliveries(endpoints: readonly string[], now: Date, leaseUntil: Date, limit: number): Promise<readonly QueuedDelivery[]>;
	claimOrphanedDeliveries(known: readonly string[], dueBefore: Date, leaseUntil: Date, limit: number): Promise<readonly QueuedDelivery[]>;
	extendLease(id: string, lease: string, until: Date): Promise<boolean>;
	scheduleRetry(id: string, lease: string, dueAt: Date, failed: Failure): Promise<boolean>;
	deleteDelivery(id: string, lease: string): Promise<boolean>;
}
```

| Method | Answers | Does |
| --- | --- | --- |
| `insertDeliveries` | how many were new, `0` for no endpoints | One delivery per endpoint, due at `dueAt`, **all or none**; an id already held is kept as it is — claimed or waiting for a retry, its lease, attempts and failure untouched |
| `claimDeliveries` | the deliveries, `[]` when none | Up to `limit` due at `now`, the endpoints in the order given and each one's earliest first; each gets `attempts + 1`, a fresh lease, and is hidden until `leaseUntil` |
| `claimOrphanedDeliveries` | the deliveries, `[]` when none | The same claim, for endpoints **not** in `known`, due at `dueBefore` or earlier |
| `extendLease` | `false` when the lease is no longer held | Hides the delivery until `until` |
| `scheduleRetry` | `false` when the lease is no longer held | Due again at `dueAt`, remembering `failed`; releases the lease |
| `deleteDelivery` | `false` when the lease is no longer held, or the delivery is gone | Removes it: delivered, or given up |

The rules an adapter keeps, each checked by the suite:

1. **An absence is `[]` or `false`. A failure throws** — `StoreFailure` from
   `@softistx/janus`, with `cause`. Never `catch { return [] }`: a claim that
   answers "nothing due" for an outage holds every delivery back without a
   word.
2. **Each method is atomic.** Two claims running at once never answer the
   same delivery — a Lua script, a transaction, a `SELECT … FOR UPDATE SKIP
   LOCKED`.
3. **Bytes round-trip**: the event's five fields exactly as written — and its `provider`, on a
   `user.socialLinked` or `user.socialUnlinked` —
   `occurredAt` to the millisecond, as a `Date`.
4. **Time is passed in.** A queue never reads a clock of its own.
5. **"The lease is no longer held"** means the lease stored differs from the
   one passed: another claim took the delivery over after the lease lapsed,
   or `scheduleRetry` released it. A lease that lapsed and was never taken
   over still matches — harmless.
6. **A claimed delivery stays where it waits**, hidden until `leaseUntil`,
   then due again: a lapsed lease needs no sweep, the next claim takes it.

It holds the event and the endpoint's id — **never the URL** (its query may
hold a receiver's token) **and never a secret**.

## Writing an adapter

On Redis, use
[`@softistx/janus-webhooks-redis`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus-webhooks-redis)
rather than writing one: it passes this suite against a real Redis, outages
included, and its
[sources](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-webhooks-redis/src)
show a database adapter of this port — one Lua script per method.

The memory reference, `createMemoryWebhookQueue()`, is the shortest correct
adapter: a `Map`, and every method doing all its work before its first
`await`. A database adapter keeps the same shape. What it throws:

```ts
import { StoreFailure } from '@softistx/janus';
import type { WebhookQueue } from '@softistx/janus-webhooks';

export function createMyWebhookQueue(db: Db): WebhookQueue {
	return {
		async claimDeliveries(endpoints, now, leaseUntil, limit) {
			try {
				return await db.claim(endpoints, now, leaseUntil, limit); // one atomic statement
			} catch (cause) {
				throw new StoreFailure('webhookQueue.claimDeliveries: the queue could not answer', {
					operation: 'claimDeliveries',
					cause,
				});
			}
		},
		// …the five others, the same way
	};
}
```

`@softistx/janus` is a **peer** of the adapter, never a dependency: two copies
of it define two `StoreFailure` classes, and the suite's `instanceof` probe
fails the adapter that installs its own.

An adapter that takes limits accepts `WebhookQueueLimits` among its options
and reads them through `readWebhookQueueLimits(options, 'createMyWebhookQueue')`:
it checks them once — a `TypeError` naming your function — and answers
`{ maxInFlight, maxPending, groupOf(endpoint), refuse(event, endpoints) }`,
so every queue refuses and reports the same way. The port's six methods do
not change: an insert past `maxPending` leaves the endpoint out, answers the
count without it, and calls `refuse`. A queue that applies `maxInFlight` also
sets the optional property `capsInFlight: true` on the queue it returns, so the
pump claims again as soon as a request ends; without it the pump claims as
it did before the limits existed. A wrapper around a queue forwards
`capsInFlight` (spread the queue it wraps).

## Testing an adapter

`@softistx/janus-webhooks/conformance` runs the port's cases against a harness
that opens a **fresh, empty** queue per case. `faults` makes one method fail
the way the database fails — cut the connection, revoke a permission — and
its absence is reported, never passed over:

```ts
import { describe, it } from 'bun:test';
import { describeWebhookQueues } from '@softistx/janus-webhooks/conformance';

describeWebhookQueues({
	name: 'my queue',
	runner: { describe, it }, // under bun test, pass them: they are not on globalThis
	harness: {
		async open() {
			const db = await openEmptyDatabase();
			return {
				queue: createMyWebhookQueue(db),
				// Every call to that method fails from now on, until the case closes.
				faults: { fail: async (method) => db.failEvery(method) },
				close: () => db.drop(),
			};
		},
	},
});
```

Under vitest with `globals: true`, or jest, `runner` may be left out. The
cases are data too — `allWebhookQueueCases` and `runWebhookQueueCase(case,
harness)` run them with no test framework — and
`referenceWebhookQueueHarness()` is the harness the reference passes with.

| Case | What fails it |
| --- | --- |
| `queue.roundTrip` | an event that comes back altered, a date as a string, `attempts` not `1` after one claim |
| `queue.genericEvent` | an event with a `data` that comes back as a user event, with its `data` altered or dropped, or with a `userId` invented |
| `queue.provider` | the `provider` of a `user.socialLinked` or `user.socialUnlinked` event dropped, or invented on another event |
| `queue.everyType` | an event type stored or answered as another, or as a fixed one |
| `queue.notBeforeDue` | a claim that answers a delivery a millisecond early, or `null` for none |
| `queue.insertIsIdempotent` | a second insert of the same event making a second delivery |
| `queue.insertNoEndpoint` | an insert for no endpoints that answers anything but `0`, or leaves something |
| `queue.rejectedInsertLeavesNothing` | an insert that rejects and leaves some endpoints behind — needs `faults`, and proves all-or-none only when the fault interrupts the write, not when it fails the call before it starts |
| `queue.endpointsFilter` | a claim that answers an endpoint it was not asked for |
| `queue.earliestFirstAndLimit` | a claim that ignores due order, the endpoints' order, or `limit` |
| `lease.hidden`, `lease.expires`, `lease.extend` | a claimed delivery claimable again before its lease ends, or never after |
| `lease.insertKeepsClaim`, `lease.insertKeepsRetry` | an insert of the same event again that overwrites a delivery claimed or waiting for a retry — answers more than `0`, shows it, resets its attempts or its failure |
| `lease.staleLease` | a write with a lease another claim took over that answers `true`, or changes anything |
| `lease.scheduleRetry`, `lease.delete` | a retry due early, a failure forgotten, a delivery that comes back |
| `lease.failureRoundTrip` | a failure with no status — `{ status: null, error: 'TimeoutError' }` — stored as another, or its error dropped |
| `lease.concurrentClaims` | 20 claims at once answering one delivery twice |
| `orphans.onlyUnknownAndOverdue` | an orphan claim that takes a known endpoint's delivery, or one not overdue |
| `orphans.limit` | an orphan claim that ignores `limit` |
| `outage.<method>` | a method that answers `[]`, `false` or `0` when the queue cannot answer |

An adapter that takes [limits](#limits-per-endpoint-or-per-owner) runs a
second suite, whose harness opens a fresh queue **with the limits a case
asks for**. It is opt-in: an adapter without limits does not run it.

```ts
import { describe, it } from 'bun:test';
import { describeWebhookQueueLimits } from '@softistx/janus-webhooks/conformance';

describeWebhookQueueLimits({
	name: 'my queue',
	runner: { describe, it },
	harness: {
		async open(limits) {
			const db = await openEmptyDatabase();
			return { queue: createMyWebhookQueue(db, limits), close: () => db.drop() };
		},
	},
});
```

| Case | What fails it |
| --- | --- |
| `limits.rotatingStart` | an orphan claim that always starts from the same endpoint, so one backlog takes every claim |
| `limits.maxInFlight` | a claim that answers more than `maxInFlight` of one endpoint at once, or does not free a slot at a delete or a lapsed lease |
| `limits.maxInFlightOrphans` | an orphan claim that ignores `maxInFlight`, or a retry scheduled that does not free its slot |
| `limits.maxPending` | an insert past `maxPending` that is queued, counted, not reported — or that keeps the other endpoints out |
| `limits.groupOf` | caps counted per endpoint when `groupOf` names a group |

`webhookQueueLimitCases` and `runWebhookQueueLimitCase(case, harness)` run
them with no test framework.

In a test of your own application, share one `createMemoryWebhookQueue()`
between two `webhooks()` to play two processes: close the first after a
failure, and the second sends the retry.

## See also

- [Sending webhooks](sending.md) — every option, giving up, `close()`
- [Troubleshooting](../troubleshooting.md) — `JANUS_WEBHOOK_QUEUE_FAILED`, orphans, a webhook received twice
- [`@softistx/janus-webhooks-redis`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus-webhooks-redis) — the Redis queue, and its [wiring guide](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-webhooks-redis/docs/guide/wiring.md): the prefix, the connection's options, what Redis must be configured with
- [Roadmap](../roadmap.md) — what is coming, and what shipped
