import { describe, expect, it } from 'bun:test';
import { ada } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import type { UserEvent } from '../events';
import { setup, signedIn } from './api-keys.fixtures';

const lifetime = '30d';
const w1 = { type: 'workspace', id: 'w1' };

/** An instance whose listener records the API key events it hears. */
function recording() {
	const heard: UserEvent[] = [];
	const context = setup({
		maxActive: 10,
		events: (event) => {
			if (event.type.startsWith('user.apiKey')) heard.push(event);
		},
	});
	return { context, heard };
}

describe('API key events', () => {
	it('sends user.apiKeyCreated once a key is stored, naming the user and nothing of the key', async () => {
		const { context, heard } = recording();
		const { current, user } = await signedIn(context);

		const { apiKey, token } = await context.auth.apiKeys.create(current, {
			name: 'CI',
			lifetime,
		});

		expect(heard).toEqual([
			{
				id: expect.any(String),
				type: 'user.apiKeyCreated',
				occurredAt: apiKey.createdAt,
				userId: user.id,
				userType: 'user',
			},
		]);
		const written = JSON.stringify(heard);
		expect(written).not.toContain(apiKey.id);
		expect(written).not.toContain(token);
	});

	it('sends nothing for a create that is refused', async () => {
		const { context, heard } = recording();
		const { current } = await signedIn(context);

		expect(
			await rejection(
				context.auth.apiKeys.create(current, { name: '', lifetime }),
			),
		).toMatchObject({ code: 'API_KEY_INVALID', field: 'name' });

		expect(heard).toEqual([]);
	});

	it('sends user.apiKeyRevoked with count 1 for a single revoke, none for a key already revoked', async () => {
		const { context, heard } = recording();
		const { current, user } = await signedIn(context);
		const { apiKey } = await context.auth.apiKeys.create(current, {
			name: 'CI',
			lifetime,
		});
		heard.length = 0;

		await context.auth.apiKeys.revoke(apiKey.id, { owner: user });
		await context.auth.apiKeys.revoke(apiKey.id, { owner: user });

		expect(heard).toEqual([
			{
				id: expect.any(String),
				type: 'user.apiKeyRevoked',
				occurredAt: context.clock.now(),
				userId: user.id,
				userType: 'user',
				count: 1,
			},
		]);
		expect(JSON.stringify(heard)).not.toContain(apiKey.id);
	});

	it('sends ONE event with the count for revokeAll, and none when no key stands', async () => {
		const { context, heard } = recording();
		const { current, user } = await signedIn(context);
		for (const name of ['a', 'b', 'c']) {
			await context.auth.apiKeys.create(current, { name, lifetime });
		}
		heard.length = 0;

		expect(await context.auth.apiKeys.revokeAll(user)).toBe(3);
		expect(await context.auth.apiKeys.revokeAll(user)).toBe(0);

		expect(heard).toHaveLength(1);
		expect(heard[0]).toMatchObject({
			type: 'user.apiKeyRevoked',
			userId: user.id,
			count: 3,
		});
	});

	it('sends ONE event with the count for revokeAllBound, and none for nothing bound', async () => {
		const { context, heard } = recording();
		const { current, user } = await signedIn(context);
		for (const name of ['a', 'b']) {
			await context.auth.apiKeys.create(current, {
				name,
				lifetime,
				bound: w1,
			});
		}
		await context.auth.apiKeys.create(current, { name: 'free', lifetime });
		heard.length = 0;

		expect(await context.auth.apiKeys.revokeAllBound(user, w1)).toBe(2);
		expect(
			await context.auth.apiKeys.revokeAllBound(user, {
				type: 'workspace',
				id: 'none',
			}),
		).toBe(0);

		expect(heard).toHaveLength(1);
		expect(heard[0]).toMatchObject({ userId: user.id, count: 2 });
	});

	it('sends nothing for a revoke of a key that is not found, or an id that is no user', async () => {
		const { context, heard } = recording();
		await signedIn(context);
		heard.length = 0;

		expect(
			await rejection(
				context.auth.apiKeys.revoke('019a0000-0000-7000-8000-000000000000'),
			),
		).toMatchObject({ code: 'NOT_FOUND' });
		await context.auth.apiKeys.revokeAll('nobody');

		expect(heard).toEqual([]);
	});

	it('sends one user.apiKeyRevoked when a password reset revokes the keys, none when it keeps them', async () => {
		for (const [revokeOnPasswordReset, expected] of [
			[true, [2]],
			[false, []],
		] as const) {
			const heard: UserEvent[] = [];
			const context = setup({
				revokeOnPasswordReset,
				events: (event) => {
					if (event.type === 'user.apiKeyRevoked') heard.push(event);
				},
			});
			const { current } = await signedIn(context);
			await context.auth.apiKeys.create(current, { name: 'a', lifetime });
			await context.auth.apiKeys.create(current, { name: 'b', lifetime });
			const link = await context.auth.resetPassword.request(ada.email);

			await context.auth.resetPassword.confirm(
				link?.token ?? '',
				'brand new password',
			);

			expect(heard.map((event) => event.count)).toEqual([...expected]);
		}
	});
});
