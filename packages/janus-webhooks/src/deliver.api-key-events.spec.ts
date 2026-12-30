import { describe, expect, it } from 'bun:test';
import type { UserEvent } from '@softistx/janus';
import { webhooks } from './deliver';
import { endpoint, event, secret, url } from './deliver.fixtures';
import { verifyWebhook } from './payload';

// The API key events of @softistx/janus: posted with the user alone — never
// a key id, a secret or the count of a bulk revoke.

const created: UserEvent = Object.freeze({
	...event,
	type: 'user.apiKeyCreated',
});
const revoked: UserEvent = Object.freeze({
	...event,
	type: 'user.apiKeyRevoked',
	count: 3,
});

describe('webhooks, on an API key event', () => {
	it.each([created, revoked])(
		'posts $type with the user and nothing else, which verifyWebhook reads back',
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
				data: { userId: event.userId, userType: event.userType },
			});
			const read = verifyWebhook({
				secrets: [secret],
				headers: Object.fromEntries(
					new Headers(sent[0]?.init.headers).entries(),
				),
				body,
			});
			expect(read?.type).toBe(given.type);
			expect(read?.count).toBeUndefined();
		},
	);
});
