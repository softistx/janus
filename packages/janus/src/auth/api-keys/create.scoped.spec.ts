import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { createMemoryApiKeys } from '../port/memory';
import { setup, signedIn } from './api-keys.fixtures';

const lifetime = '30d';
const workspace = { type: 'workspace', id: 'w1' };

/** The memory store with only the required methods: no `bound` capability. */
function requiredOnly() {
	const {
		listBoundApiKeys: _l,
		revokeBoundApiKeys: _r,
		updateApiKey: _u2,
		listUserBoundApiKeys: _u,
		listExpiringApiKeys: _e,
		markApiKeyExpiryNotified: _m,
		...store
	} = createMemoryApiKeys();
	return store;
}

describe('apiKeys.create with scopes and bound', () => {
	it('stores them on the key and answers them on the key principal', async () => {
		const context = setup();
		const { current } = await signedIn(context);

		const { apiKey, token } = await context.auth.apiKeys.create(current, {
			name: 'Agent',
			lifetime,
			scopes: ['mcp:read', 'mcp:write', 'mcp:read'],
			bound: { ...workspace, extra: 'dropped' } as typeof workspace,
		});

		expect(apiKey.scopes).toEqual(['mcp:read', 'mcp:write']);
		expect(apiKey.bound).toEqual(workspace);
		expect(apiKey.expiryNotifiedAt).toBeNull();
		expect(await context.keys.findApiKey(apiKey.id)).toMatchObject({
			scopes: ['mcp:read', 'mcp:write'],
			bound: workspace,
		});

		const principal = await context.auth.authenticate(
			{ authorization: `Bearer ${token}` },
			{ apiKey: true },
		);
		expect(principal).toMatchObject({
			via: 'apiKey',
			scopes: ['mcp:read', 'mcp:write'],
			bound: workspace,
			apiKey: { scopes: ['mcp:read', 'mcp:write'], bound: workspace },
		});
	});

	it('stores a key without them exactly as before, and answers null for both', async () => {
		const context = setup();
		const { current } = await signedIn(context);

		const { apiKey, token } = await context.auth.apiKeys.create(current, {
			name: 'CI',
			lifetime,
		});

		const stored = await context.keys.findApiKey(apiKey.id);
		expect(Object.keys(stored ?? {}).sort()).toEqual([
			'createdAt',
			'expiresAt',
			'id',
			'lastUsedAt',
			'name',
			'revokedAt',
			'secretHash',
			'userId',
		]);
		expect(apiKey).toMatchObject({ scopes: null, bound: null });
		expect(
			await context.auth.authenticate(
				{ authorization: `Bearer ${token}` },
				{ apiKey: true },
			),
		).toMatchObject({ via: 'apiKey', scopes: null, bound: null });
	});

	it('refuses scopes that are not 1 to 32 scope tokens, with API_KEY_INVALID and field scopes', async () => {
		const context = setup();
		const { current } = await signedIn(context);
		const tooMany = Array.from({ length: 33 }, (_, i) => `s${i}`);

		for (const scopes of [
			[],
			[''],
			['has space'],
			['quote"'],
			['back\\slash'],
			['x'.repeat(101)],
			[3],
			'mcp:read',
			null,
			tooMany,
		]) {
			expect(
				await rejection(
					context.auth.apiKeys.create(current, {
						name: 'CI',
						lifetime,
						scopes: scopes as string[],
					}),
				),
			).toMatchObject({ code: 'API_KEY_INVALID', field: 'scopes' });
		}
		expect(await context.auth.apiKeys.list(current.user)).toMatchObject({
			items: [],
		});
	});

	it('refuses a bound object that is not { type, id }, with API_KEY_INVALID and field bound', async () => {
		const context = setup();
		const { current } = await signedIn(context);

		for (const bound of [
			null,
			'w1',
			{ type: 'workspace' },
			{ id: 'w1' },
			{ type: '', id: 'w1' },
			{ type: 'workspace', id: '' },
			{ type: 'x'.repeat(65), id: 'w1' },
			{ type: 'workspace', id: 'x'.repeat(201) },
			{ type: 'workspace', id: 'nul\u0000' },
			{ type: 'workspace', id: 7 },
		]) {
			expect(
				await rejection(
					context.auth.apiKeys.create(current, {
						name: 'CI',
						lifetime,
						bound: bound as typeof workspace,
					}),
				),
			).toMatchObject({ code: 'API_KEY_INVALID', field: 'bound' });
		}
	});

	it('refuses scopes or bound on a store that cannot keep them, with a TypeError and nothing written', async () => {
		const keys = requiredOnly();
		const context = setup({ keys });
		const { current, user } = await signedIn(context);

		for (const extra of [{ scopes: ['mcp:read'] }, { bound: workspace }]) {
			const error = await rejection(
				context.auth.apiKeys.create(current, {
					name: 'CI',
					lifetime,
					...extra,
				}),
			);
			expect(error).toBeInstanceOf(TypeError);
			expect(String(error)).toContain('cannot keep scopes or a bound object');
		}
		expect(
			(await keys.listUserApiKeys(user.id, { first: 10, after: null })).items,
		).toEqual([]);
		// A malformed one is still the request's fault, refused as on any store.
		expect(
			await rejection(
				context.auth.apiKeys.create(current, {
					name: 'CI',
					lifetime,
					scopes: null as unknown as string[],
				}),
			),
		).toMatchObject({ code: 'API_KEY_INVALID', field: 'scopes' });
		// Without either, such a store still makes keys.
		await context.auth.apiKeys.create(current, { name: 'CI', lifetime });
	});
});
