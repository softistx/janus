import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { createMemoryApiKeys } from '../port/memory';
import {
	type setup,
	setupService,
	signedIn as signedInUser,
} from './api-keys.fixtures';

const owner = { type: 'account', id: 'a1' };
const other = { type: 'account', id: 'a2' };
const scopes = ['mail:send'];

const signedIn = (context: ReturnType<typeof setupService>) =>
	signedInUser(context as unknown as ReturnType<typeof setup>);

async function withKey(options: Parameters<typeof setupService>[0] = {}) {
	const context = setupService(options);
	const { current } = await signedIn(context);
	const made = await context.auth.apiKeys.createService(current, {
		name: 'Mailer',
		owner,
		scopes,
		lifetime: '30d',
		details: { domains: ['example.org'] },
	});
	return { context, current, key: made.apiKey };
}

describe('apiKeys.updateOwned', () => {
	it('renames a key and answers it as written', async () => {
		const { context, current, key } = await withKey();
		const updated = await context.auth.apiKeys.updateOwned(
			current,
			owner,
			key.id,
			{ name: '  Billing  ' },
		);
		expect(updated).toMatchObject({
			id: key.id,
			name: 'Billing',
			scopes,
			details: { domains: ['example.org'] },
			replacedBy: null,
		});
		expect((await context.keys.findApiKey(key.id))?.name).toBe('Billing');
	});

	it('re-scopes a key, asking authorize about the new scopes', async () => {
		const asked: (readonly string[])[] = [];
		const { context, current, key } = await withKey({
			authorize: (request) => {
				asked.push(request.scopes);
				return true;
			},
		});
		asked.length = 0;
		const updated = await context.auth.apiKeys.updateOwned(
			current,
			owner,
			key.id,
			{ scopes: ['mail:send', 'mail:read'] },
		);
		expect(updated.scopes).toEqual(['mail:send', 'mail:read']);
		expect(asked).toEqual([['mail:send', 'mail:read']]);
	});

	it('refuses with API_KEY_REFUSED, writing nothing, when authorize says no', async () => {
		let allowed = true;
		const { context, current, key } = await withKey({
			authorize: () => allowed,
		});
		allowed = false;
		const refused = await rejection(
			context.auth.apiKeys.updateOwned(current, owner, key.id, {
				scopes: ['admin'],
			}),
		);
		expect(refused).toMatchObject({ code: 'API_KEY_REFUSED' });
		expect((await context.keys.findApiKey(key.id))?.scopes).toEqual(scopes);
	});

	it('clears the details with null and keeps them when absent', async () => {
		const { context, current, key } = await withKey();
		const kept = await context.auth.apiKeys.updateOwned(
			current,
			owner,
			key.id,
			{
				name: 'x',
			},
		);
		expect(kept.details).toEqual({ domains: ['example.org'] });
		const cleared = await context.auth.apiKeys.updateOwned(
			current,
			owner,
			key.id,
			{ details: null },
		);
		expect(cleared.details).toBeNull();
		expect((await context.keys.findApiKey(key.id))?.details).toBeUndefined();
	});

	it('refuses a bad field with API_KEY_INVALID and writes nothing', async () => {
		const { context, current, key } = await withKey();
		const refuse = (patch: object) =>
			rejection(
				context.auth.apiKeys.updateOwned(current, owner, key.id, patch),
			);
		expect(await refuse({ name: ' ' })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'name',
		});
		expect(await refuse({ scopes: [] })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'scopes',
		});
		expect(await refuse({ details: [1] })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'details',
		});
		expect((await context.keys.findApiKey(key.id))?.name).toBe('Mailer');
	});

	it('answers an empty patch with the key as it is, without writing', async () => {
		const writes: string[] = [];
		const base = createMemoryApiKeys();
		const keys = {
			...base,
			updateApiKey: async (id: string, patch: object) => {
				writes.push(id);
				return base.updateApiKey?.(id, patch) ?? null;
			},
		};
		const { context, current, key } = await withKey({ keys });
		const same = await context.auth.apiKeys.updateOwned(
			current,
			owner,
			key.id,
			{},
		);
		expect(same).toEqual(key);
		expect(writes).toEqual([]);
	});

	it('is NOT_FOUND for another owner, a user key, a revoked key, a replaced key and an unknown id', async () => {
		const { context, current, key } = await withKey();
		const { auth } = context;
		const theirs = await auth.apiKeys.createService(current, {
			name: 'k',
			owner: other,
			scopes,
			lifetime: 'never',
		});
		const user = await auth.apiKeys.create(current, {
			name: 'u',
			lifetime: '30d',
			bound: owner,
		});
		const revoked = await auth.apiKeys.createService(current, {
			name: 'r',
			owner,
			scopes,
			lifetime: 'never',
		});
		await auth.apiKeys.revokeOwned(owner, revoked.apiKey.id);
		const rotated = await auth.apiKeys.rotateOwned(current, owner, key.id, {
			grace: '1h',
		});

		for (const id of [
			theirs.apiKey.id,
			user.apiKey.id,
			revoked.apiKey.id,
			rotated.replaced.id,
			'nope',
		]) {
			expect(
				await rejection(
					auth.apiKeys.updateOwned(current, owner, id, { name: 'x' }),
				),
			).toMatchObject({ code: 'NOT_FOUND' });
		}
	});

	it('is NOT_FOUND when the store answers null, a key lost since it was read', async () => {
		const keys = { ...createMemoryApiKeys(), updateApiKey: async () => null };
		const { context, current, key } = await withKey({ keys });
		const lost = await rejection(
			context.auth.apiKeys.updateOwned(current, owner, key.id, { name: 'x' }),
		);
		expect(lost).toMatchObject({ code: 'NOT_FOUND' });
	});

	it('throws a TypeError, before any write, for a store without update', async () => {
		const { updateApiKey: _u, ...store } = createMemoryApiKeys();
		const bare = setupService({ keys: store });
		const { current } = await signedIn(bare);
		const failure = await rejection(
			bare.auth.apiKeys.updateOwned(current, owner, 'x'.repeat(26), {
				name: 'x',
			}),
		);
		expect(failure).toBeInstanceOf(TypeError);
	});

	it('asks for a fresh proof', async () => {
		const { context, current, key } = await withKey();
		context.clock.advance(60 * 60_000);
		const stale = await rejection(
			context.auth.apiKeys.updateOwned(current, owner, key.id, { name: 'x' }),
		);
		expect(stale).toMatchObject({ code: 'STEP_UP_REQUIRED' });
	});
});
