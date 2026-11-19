/**
 * What `webhooks()` refuses at compile time, and what it fits: each
 * `@ts-expect-error` is a mistake that must not compile. Checked by
 * `tsc --noEmit`, never run.
 */

import {
	createMemoryStores,
	janus,
	scryptHasher,
	type UserEvent,
} from '@softistx/janus';
import { z } from 'zod';
import {
	type Attempt,
	createMemoryWebhookQueue,
	type GivingUp,
	type StandardWebhook,
	verifyStandardWebhook,
	verifyWebhook,
	type WebhookEvent,
	type WebhookQueue,
	webhooks,
} from '../../src/index';

const secret = 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw';
const url = 'https://hooks.example.test/janus';

// What janus({ events }) takes: the delivery is the listener.
const listener = webhooks({ endpoints: [{ url, secrets: [secret] }] });
janus({
	user: z.strictObject({ email: z.email() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	events: listener,
});
const closing: Promise<void> = listener.close();

// An endpoint with no secret: signed by nothing.
// @ts-expect-error secrets holds at least one
webhooks({ endpoints: [{ url, secrets: [] }] });

// A secret read from the environment may be missing.
// @ts-expect-error string | undefined is not a secret
webhooks({ endpoints: [{ url, secrets: [process.env.WEBHOOK_SECRET] }] });

// A type janus never sends.
// @ts-expect-error the ten user event types, no other
webhooks({ endpoints: [{ url, secrets: [secret], types: ['user.signedIn'] }] });

// The change events of @softistx/janus 0.13 are types an endpoint may take.
webhooks({
	endpoints: [
		{
			url,
			secrets: [secret],
			types: ['user.passwordChanged', 'user.emailChanged'],
		},
	],
});

// A retry written as a bare string.
// @ts-expect-error a Duration: a number of ms, or '5s', '5m', '2h'…
webhooks({ endpoints: [{ url, secrets: [secret] }], retries: ['soon'] });

// A receiver with no secret would vouch for nothing.
// @ts-expect-error secrets holds at least one
verifyWebhook({ secrets: [], headers: {}, body: '' });

// A queue shared by every process, and the listener janus takes from it.
const queue = createMemoryWebhookQueue();
const queued = webhooks({
	endpoints: [{ id: 'crm', url, secrets: [secret] }],
	queue,
});
janus({
	user: z.strictObject({ email: z.email() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	events: queued,
});

// A queue missing a method would lose deliveries on the first retry.
const { extendLease: _, ...partial } = queue;
// @ts-expect-error a WebhookQueue implements all six methods
webhooks({ endpoints: [{ url, secrets: [secret] }], queue: partial });

// A concurrency read from the environment, not parsed.
// @ts-expect-error a number of requests
webhooks({ endpoints: [{ url, secrets: [secret] }], concurrency: '4' });

// An endpoint id written as a number.
// @ts-expect-error an id is a string
webhooks({ endpoints: [{ id: 1, url, secrets: [secret] }] });

// A switch written for 0.1.0's two reasons misses the third.
function explain(reason: GivingUp): string {
	switch (reason.why) {
		case 'retriesRanOut':
			return 'every attempt failed';
		case 'closed':
			return 'close() came first';
		default: {
			// @ts-expect-error 'endpointRemoved' is a reason too
			const exhausted: never = reason.why;
			return exhausted;
		}
	}
}

// A delivery to an endpoint no longer configured names no URL.
webhooks({
	endpoints: [{ id: 'crm', url, secrets: [secret] }],
	queue,
	// @ts-expect-error url is string | null: null once the endpoint is removed
	onGivingUp: (delivery) => delivery.url.length,
});

// With a queue, the listener's answer is the insert, to await.
const inserted: Promise<void> | undefined = queued({
	id: '0199a0db-f800-7000-8000-000000000001',
	type: 'user.created',
	occurredAt: new Date(),
	userId: '0199a0db-f800-7000-8000-000000000002',
	userType: 'user',
});
const shared: WebhookQueue = queue;

// A verified request may be a forgery: null until checked.
const received = verifyWebhook({ secrets: [secret], headers: {}, body: '' });
// @ts-expect-error UserEvent | null
const userId: string = received.userId;

// verifyStandardWebhook: the same refusals for any Standard Webhooks sender.
// @ts-expect-error secrets holds at least one
verifyStandardWebhook({ secrets: [], headers: {}, body: '' });

declare const fromEnvironment: string | undefined;
// @ts-expect-error a secret read from the environment may be undefined
verifyStandardWebhook({ secrets: [fromEnvironment], headers: {}, body: '' });

const message = verifyStandardWebhook({
	secrets: [secret],
	headers: {},
	body: '',
	toleranceMs: 60_000,
});
// @ts-expect-error StandardWebhook | null
const payload: unknown = message.payload;
const checked: StandardWebhook | null = message;
const parts: [string, Date, unknown] | null =
	checked === null ? null : [checked.id, checked.timestamp, checked.payload];

// Events of any type: the type parameter names them. Left out, the
// listener takes janus's user events, as before.
type OrderCreated = WebhookEvent<'order.created', { orderId: string }>;
const orders = webhooks<OrderCreated>({
	endpoints: [{ id: 'a', url, secrets: [secret], types: ['order.created'] }],
});
orders({
	id: 'evt_1',
	type: 'order.created',
	occurredAt: new Date(),
	data: { orderId: 'o_1' },
});
// @ts-expect-error a user event is not an order
orders({ ...({} as UserEvent), data: undefined });
listener({
	id: 'evt_1',
	// @ts-expect-error the user listener takes no order
	type: 'order.created',
	occurredAt: new Date(),
	data: {},
});

// The endpoints of an event, resolved at send time, and what onAttempt gets.
const tenants = webhooks<OrderCreated>({
	endpoints: async (event) => [
		{
			id: `t-${event.data.orderId}`,
			url,
			secrets: [secret, secret],
			disabled: false,
		},
	],
	onAttempt: (attempt: Attempt<OrderCreated>) => {
		attempt.event.data.orderId.trim();
	},
	onGivingUp: (delivery) => {
		delivery.event.data.orderId.trim();
	},
});
// @ts-expect-error the resolver must return endpoints, not urls
webhooks<OrderCreated>({ endpoints: () => [url] });

export {
	closing,
	explain,
	inserted,
	orders,
	parts,
	payload,
	shared,
	tenants,
	userId,
};
