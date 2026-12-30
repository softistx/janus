import { describe, expect, it } from 'bun:test';
import type { UserEvent } from '@softistx/janus';
import { webhooks } from './deliver';
import {
	endpoint,
	event,
	givingUps,
	secret,
	until,
	url,
} from './deliver.fixtures';
import type { SendableEvent } from './event-types';
import { verifyWebhook } from './payload';
import {
	now,
	request as request2,
	secret as secret2,
} from './payload.fixtures';
import { createMemoryWebhookQueue } from './queue/memory';
import type { WebhookQueue } from './queue/types';

// The social events of @softistx/janus: posted with the provider's name, and
// nothing else they could carry (never an account id or an e-mail).

const linked: UserEvent = Object.freeze({
	...event,
	type: 'user.socialLinked',
	provider: 'google',
});
const unlinked: UserEvent = Object.freeze({
	...event,
	type: 'user.socialUnlinked',
	provider: 'github',
});

describe('webhooks, on a social link', () => {
	it.each([linked, unlinked])(
		'posts $type with its provider, which verifyWebhook reads back',
		async (given) => {
			const { sent, fetch } = endpoint(204);
			const listener = webhooks({
				endpoints: [{ url, secrets: [secret] }],
				fetch,
			});

			void listener(given);
			await listener.close();

			const body = String(sent[0]?.init.body);
			expect(JSON.parse(body)).toEqual({
				type: given.type,
				timestamp: event.occurredAt.toISOString(),
				data: {
					userId: event.userId,
					userType: event.userType,
					provider: given.provider,
				},
			});
			const headers = sent[0]?.init.headers;
			const read = verifyWebhook({
				secrets: [secret],
				headers: Object.fromEntries(new Headers(headers).entries()),
				body,
			});
			expect(read?.type).toBe(given.type);
			expect(read?.provider).toBe(given.provider);
		},
	);

	it('posts no provider on any other type, even when the event holds one', async () => {
		const { sent, fetch } = endpoint(204);
		const listener = webhooks({
			endpoints: [{ url, secrets: [secret] }],
			fetch,
		});

		void listener({ ...event, provider: 'google' });
		await listener.close();

		expect(JSON.parse(String(sent[0]?.init.body)).data).toEqual({
			userId: event.userId,
			userType: event.userType,
		});
	});

	it('hands a queue of yours the provider, and nothing else beyond the five fields', async () => {
		const memory = createMemoryWebhookQueue();
		const inserted: SendableEvent[] = [];
		const queue: WebhookQueue = {
			...memory,
			insertDeliveries(given, to, at) {
				inserted.push(given);
				return memory.insertDeliveries(given, to, at);
			},
		};
		const listener = webhooks({
			endpoints: [{ id: 'crm', url, secrets: [secret] }],
			queue,
			fetch: endpoint(204).fetch,
		});

		await listener({ ...linked, formerEmail: 'old@example.test' });
		await listener.close();

		expect(inserted).toEqual([linked]);
	});

	it('reports a delivery given up with its provider', async () => {
		const { given, onGivingUp } = givingUps();
		const listener = webhooks({
			endpoints: [{ url, secrets: [secret] }],
			fetch: endpoint(204).fetch,
			onGivingUp,
		});
		await listener.close();

		void listener(linked);
		await until(() => given.length > 0);

		expect(given[0]?.[0].event.provider).toBe('google');
	});

	it('reads a social body that carries no provider (an older sender) as an event without one, and refuses a provider that is not text', () => {
		const body = (provider?: unknown) =>
			JSON.stringify({
				type: 'user.socialLinked',
				timestamp: now.toISOString(),
				data: { userId: 'u1', userType: 'patient', provider },
			});
		const bare = verifyWebhook({
			secrets: [secret2],
			now,
			...request2({ body: body() }),
		});
		expect(bare).not.toBeNull();
		expect(bare).not.toHaveProperty('provider');
		expect(
			verifyWebhook({
				secrets: [secret2],
				now,
				...request2({ body: body(7) }),
			}),
		).toBeNull();
	});
});
