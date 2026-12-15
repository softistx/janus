# Multi-tenant, and events of any type

This page is for sending webhooks that are not only `@softistx/janus` user
events — an order created, an invoice paid — and for one application, one
queue and one listener that deliver them to **many tenants**, each with its
own URL, secrets and event types, read from your database as events happen.

```ts
import { webhooks, type WebhookEvent } from '@softistx/janus-webhooks';

type OrderCreated = WebhookEvent<'order.created', { orderId: string; total: number }>;

const secret = process.env.ORDERS_WEBHOOK_SECRET;
if (!secret) throw new Error('ORDERS_WEBHOOK_SECRET is not set');

const listener = webhooks<OrderCreated>({
	endpoints: [{ url: 'https://shop.example.com/hooks', secrets: [secret], types: ['order.created'] }],
});

await listener({
	id: crypto.randomUUID(), // the webhook-id header: the receiver's key to handle it once
	type: 'order.created',
	occurredAt: new Date(),
	data: { orderId: 'ord_123', total: 4200 },
});
// POST https://shop.example.com/hooks, signed, with
// {"type":"order.created","timestamp":"2026-11-18T15:00:00.000Z","data":{"orderId":"ord_123","total":4200}}
```

The words — endpoint, delivery, attempt, give up, endpoint id — are
[the index's](../README.md#words). Everything else the
[sending guide](sending.md) says holds here: the retry schedule, `close()`,
the wire format and its signature.

## Events of any type

`webhooks<E>()` takes the event type it sends. The parameter defaults to
`UserEvent`, so a listener written before is unchanged. An event of your own
is a `WebhookEvent`:

```ts
interface WebhookEvent<T extends string = string, D extends object = Record<string, unknown>> {
	readonly id: string; // 1 to 256 printable characters, no space: it is the webhook-id header
	readonly type: T; // a name, such as 'order.created'
	readonly occurredAt: Date; // the body's timestamp
	readonly data: D; // a JSON object: what the receiver reads
}

type SendableEvent = UserEvent | WebhookEvent;
```

An event **carrying `data`** is generic: it is posted as `{ type, timestamp,
data }`, with `id` as the `webhook-id` header. One without `data` is a janus
user event, posted as before, and its `type` must be one of the twenty-three. A
listener may take both:

```ts
import type { UserEvent } from '@softistx/janus';
import { webhooks, type WebhookEvent } from '@softistx/janus-webhooks';

type OrderCreated = WebhookEvent<'order.created', { orderId: string }>;

const listener = webhooks<UserEvent | OrderCreated>({
	endpoints: [
		{ url: 'https://crm.example.com/hooks', secrets: [crmSecret] }, // every type
		{ url: 'https://shop.example.com/hooks', secrets: [shopSecret], types: ['order.created'] },
	],
});
```

Points to know:

- **`data` is stored as JSON** — copied through `JSON.stringify` when the
  event is taken. What the queue holds, what `endpoints(event)` and the
  reports see, and what the receiver gets are the same. A `Date` in `data`
  arrives as a string; a `bigint` or a cycle is refused.
- **An endpoint's `types` may name any event type.** The names are not
  checked against a list: `types: ['order.create']` is an endpoint that
  receives nothing.
- **`verifyWebhook` reads user events only.** The receiver of a generic event
  calls `verifyStandardWebhook`, the same check with no opinion on the body:
  see [the receiving guide](receiving.md#events-of-your-own-or-another-senders).
- The event is refused with a `TypeError` when its `id`, `type`, `occurredAt`
  or `data` is not what the type says: see
  [troubleshooting](../troubleshooting.md#webhooks-an-events-id-is-1-to-256-printable-characters-no-space--it-is-the-webhook-id-header).

## One queue for many tenants

Pass `endpoints` a **function** and it is asked, for each event, where it
goes:

```ts
import { createMemoryWebhookQueue, webhooks, type WebhookEvent } from '@softistx/janus-webhooks';

type AppEvent = WebhookEvent<'order.created' | 'order.shipped', { tenantId: string; orderId: string }>;

/** One row of the tenants' table: what a tenant configured. */
interface TenantEndpoint {
	readonly id: string; // stable: the queue's key
	readonly url: string;
	readonly secrets: readonly [string, ...string[]]; // two while a secret rotates
	readonly types: readonly string[] | null; // null: every type
	readonly disabledAt: Date | null;
}
declare const endpointsOf: (tenantId: string) => Promise<readonly TenantEndpoint[]>;
declare const queue: ReturnType<typeof createMemoryWebhookQueue>; // in production: createRedisWebhookQueue(redis, { prefix })

export const listener = webhooks<AppEvent>({
	queue,
	endpoints: async (event) =>
		(await endpointsOf(event.data.tenantId)).map((row) => ({
			id: row.id,
			url: row.url,
			secrets: row.secrets,
			...(row.types === null ? {} : { types: row.types as readonly AppEvent['type'][] }),
			disabled: row.disabledAt !== null,
		})),
});
```

The tenants' table, one row per endpoint:

| Column | Becomes | Notes |
| --- | --- | --- |
| `id` | `endpoint.id` | The queue's key: 1 to 64 letters, digits, `.`, `_` or `-`. **Required**, and stable — a new id is a new endpoint. |
| `url` | `endpoint.url` | `https://`; read again at each attempt, so a change of address is followed by what waits |
| `secrets` | `endpoint.secrets` | Current first; two while a [rotation](#rotating-a-secret) runs |
| `types` | `endpoint.types` | Any event type names; empty for every type |
| `disabled_at` | `endpoint.disabled` | `true` pauses the endpoint |

How the function is used:

| When | What happens |
| --- | --- |
| The event is sent | Called with the event. One delivery is inserted per returned endpoint that is not `disabled` and whose `types` take the event. It answers `[]` for a tenant with none: nothing is inserted |
| Each attempt | Called again, with the event as the queue holds it. The delivery's endpoint is looked up in the answer **by id**; the URL and secrets used are the answer's, not the ones at send time |
| The endpoint is no longer in the answer, or is `disabled` | The delivery is **given up as `endpointRemoved`** at once — no `orphanGrace` wait. No orphan sweep runs in this mode |
| The function throws or rejects at an attempt | The attempt is counted as failed and retried on the schedule; a `JANUS_WEBHOOK_RESOLVE_FAILED` warning names it. No request is made, so `onAttempt` is not called |
| The function throws or rejects when the event is sent | The listener's promise **rejects** — `janus` reports `JANUS_EVENT_FAILED` — and nothing is inserted |
| The answer is not valid | A `TypeError`, as above: an endpoint without an `id`, an answer that is not a list, two with one `id` |

With a function the listener **always returns a promise**, with or without a
`queue`: await it, or hand it to `janus({ events })`, which does.

### Rotating a secret

Change the row; nothing else restarts. The function is called at every
attempt, so a retry that waits hours is signed with the secrets the row holds
**when it is sent**:

```ts
// 1. The row holds [next, old]: every request carries two signatures.
// 2. The receiver accepts both.
// 3. Once it does, the row drops the old one: the next attempt is signed with one.
await tenants.setSecrets(endpointId, [nextSecret]);
```

Steps and order are [the sending guide's](sending.md#secrets-and-rotation);
the difference is that no process has to be redeployed.

### Disabling an endpoint after repeated failures

`onAttempt` tells you of every request; disable the endpoint in your table
when it keeps failing, and the resolver does the rest — what waits for it is
given up as `endpointRemoved` at its next attempt, and reported to
`onGivingUp`:

```ts
import { type Attempt, webhooks, type WebhookEvent } from '@softistx/janus-webhooks';

type AppEvent = WebhookEvent<'order.created', { tenantId: string; orderId: string }>;
declare const endpoints: Parameters<typeof webhooks<AppEvent>>[0]['endpoints'];
declare const store: {
	resetFailures(endpointId: string): Promise<void>;
	countFailure(endpointId: string): Promise<number>; // consecutive failures, kept in your database
	disable(endpointId: string): Promise<void>;
};

const listener = webhooks<AppEvent>({
	endpoints,
	async onAttempt(attempt: Attempt<AppEvent>) {
		if (attempt.delivered) return store.resetFailures(attempt.endpoint);
		if ((await store.countFailure(attempt.endpoint)) >= 50) await store.disable(attempt.endpoint);
	},
	async onGivingUp(delivery, reason) {
		await deadLetters.insert({ eventId: delivery.event.id, endpoint: delivery.endpoint, ...reason });
	},
});
declare const deadLetters: { insert(row: object): Promise<void> };
```

Keep the counter in your database, not in memory: any process of the
application may send a given attempt.

## `onAttempt`

Called after each request is settled and its outcome is stored — a delivery
deleted, a retry scheduled — with:

```ts
interface Attempt<E extends SendableEvent = UserEvent> {
	readonly event: E;
	readonly url: string; // may hold a token: log its origin
	readonly endpoint: string; // the endpoint's id
	readonly attempt: number; // 1-based
	readonly status: number | null; // the response's status, or null when there was none
	readonly error: string | null; // the failure's name — 'TimeoutError', 'TypeError' — or null
	readonly durationMs: number;
	readonly delivered: boolean; // a 2xx
	readonly willRetry: boolean; // false once delivered or given up — onGivingUp is told of that one
}

interface Delivery<E extends SendableEvent = UserEvent> {
	readonly event: E;
	readonly url: string | null; // null for endpointRemoved
	readonly endpoint: string;
	readonly attempts: number;
}
```

- A hook that throws or rejects **changes nothing**: the delivery goes on, and
  a `JANUS_WEBHOOK_REPORT_FAILED` warning — `webhooks: onAttempt failed on
  <type> <id>: <Name>` — says so.
- The attempt's concurrency slot is **held until it returns**. Keep it quick.
- It is **not called** when no request was made: the resolver failed, or the
  endpoint is gone.
- `onGivingUp` stays the report of a delivery's end. Use `onAttempt` for logs,
  metrics, and the decision to disable.

## Keeping one tenant from taking every slot

`concurrency` is shared by every tenant, and so is the queue. One tenant
whose endpoint answers slowly, or that produces a burst, would hold every
request in flight and delay the others. Give the queue its caps, counted per
tenant with `groupOf`:

```ts
import { createRedisWebhookQueue } from '@softistx/janus-webhooks-redis';

declare const redis: Parameters<typeof createRedisWebhookQueue>[0];
declare const audit: {
	webhookRefused(group: string | null, endpoint: string, eventId: string): void;
};

// Endpoint ids are written `<tenant>.<endpoint>`: the tenant is the group.
const queue = createRedisWebhookQueue(redis, {
	prefix: 'orders:webhooks:',
	maxInFlight: 4, // requests in flight per tenant, all processes together
	maxPending: 1_000, // deliveries held per tenant
	groupOf: (endpoint) => endpoint.split('.')[0] ?? endpoint,
	onRefused: ({ event, endpoint, group }) => audit.webhookRefused(group, endpoint, event.id),
});
```

A claim then skips a tenant that already has four requests running and takes
the next tenant's; an insert past a thousand waiting is refused and reported
to `onRefused`, never queued. Without `groupOf` the caps count per endpoint.
Even with no cap, the queue starts each claim from another endpoint in turn,
so a backlog does not take every claim. [Queues](queues.md#limits-per-endpoint-or-per-owner)
has each option and what to know before turning them on.

## Sharing one Redis

`createRedisWebhookQueue(redis, { prefix })` starts every key with `prefix`
(`janus:webhooks:` by default). Several applications, or several partitions of
one — a region, a customer's own deployment — share one Redis by giving each a
prefix of its own, and every process of one of them the same:

```ts
import { createRedisWebhookQueue } from '@softistx/janus-webhooks-redis';
import { connectRedis } from '@softistx/redis';

const redis = await connectRedis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
	enableOfflineQueue: false,
});

export const billingQueue = createRedisWebhookQueue(redis, { prefix: 'billing:webhooks:' });
export const ordersQueue = createRedisWebhookQueue(redis, { prefix: 'orders:webhooks:' });
```

Two listeners with one prefix share deliveries. With static `endpoints`, each
gives up the other's endpoints as `endpointRemoved` after `orphanGrace`; with a
function, a delivery whose id the other's function does not return is given
up at its next attempt. The queue's keys and what a delivery holds are in
[the Redis queue's wiring guide](https://github.com/softistx/janus/blob/develop/packages/janus-webhooks-redis/docs/guide/wiring.md).

## Trade-offs

- **The function runs often**: once per event, and once per attempt of every
  delivery — each claimed delivery calls it. It runs **inside the delivery's
  lease**, so a slow lookup leaves less of the lease to the request. Keep it
  to one indexed read, or a cache that you invalidate when a tenant edits
  its row.
- **A failure at send time is yours**: the listener's promise rejects and
  nothing is inserted; `janus` warns `JANUS_EVENT_FAILED`. Failing later is
  gentler — a failed attempt, retried.
- **Edits take effect on what waits.** Changing a URL, a secret or `types` is
  followed by deliveries already in the queue. A `types` change does not
  remove a delivery already inserted for an event the endpoint no longer
  takes: it is still sent. Disabling, or deleting the row, gives up what
  waits, as `endpointRemoved`, at its next attempt.
- **Ids are the contract.** The queue holds an endpoint's id and nothing else
  of it. Do not reuse an id for another endpoint while deliveries wait; make
  ids unique within one answer.
- **No orphan wait.** `orphanGrace` and the orphan sweep do not apply: a
  removed endpoint's deliveries are given up at the next attempt, not after a
  day. A rolling deploy that changes the function therefore changes where
  deliveries go at once.
- **Tenants share `concurrency`.** Without a cap, a tenant whose endpoint is
  slow ends up holding the requests in flight: see
  [keeping one tenant from taking every slot](#keeping-one-tenant-from-taking-every-slot).
- **`data` is JSON**, kept whole in the queue: keep it small, and put no
  secret in it — it sits in your queue and in every receiver's logs.

## See also

- [Sending webhooks](sending.md) — options, retries, giving up, the wire format
- [Receiving webhooks](receiving.md#events-of-your-own) — verifying an event of your own
- [Queues](queues.md) — the port, leases, and writing an adapter
- [Troubleshooting](../troubleshooting.md) — the refusals and warnings above
