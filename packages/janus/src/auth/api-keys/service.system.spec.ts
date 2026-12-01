import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { createMemoryApiKeys } from '../port/memory';
import type { ApiKeyStore } from '../port/types';
import { setupService } from './api-keys.fixtures';

const owner = { type: 'account', id: 'a1' };
const system = { actor: 'cli:provision' };
const scopes = ['mail:send'];
const WHERE = 'apiKeys.createServiceAsSystem';
const allow = { authorizeSystem: () => true };
const input = { name: 'k', owner, scopes, lifetime: '30d' } as const;

describe('apiKeys.createServiceAsSystem', () => {
	it('makes a service key with no session, no user and no member creator', async () => {
		const context = setupService(allow);
		const { apiKey, token } = await context.auth.apiKeys.createServiceAsSystem(
			system,
			{ name: 'Mailer', owner, scopes, lifetime: 'never' },
		);

		expect(token.startsWith('sl_')).toBe(true);
		expect(apiKey).toMatchObject({ name: 'Mailer', scopes, bound: owner });
		expect(await context.keys.findApiKey(apiKey.id)).toMatchObject({
			userId: null,
			expiresAt: null,
		});
		const principal = await context.auth.authenticate(
			{ authorization: `Bearer ${token}` },
			{ apiKey: true, service: true },
		);
		expect(principal).toMatchObject({ via: 'serviceKey', bound: owner });
	});

	it('asks authorizeSystem with the actor, owner and scopes, and never the member hook', async () => {
		const seen: unknown[] = [];
		let members = 0;
		const context = setupService({
			authorize: () => {
				members += 1;
				return true;
			},
			authorizeSystem: (request) => {
				seen.push(request);
				return true;
			},
		});
		await context.auth.apiKeys.createServiceAsSystem(system, input);
		expect(seen).toEqual([{ actor: 'cli:provision', owner, scopes }]);
		expect(members).toBe(0);
	});

	it('is refused with no authorizeSystem hook, naming the call and writing nothing', async () => {
		const context = setupService();
		const refused = await rejection(
			context.auth.apiKeys.createServiceAsSystem(system, input),
		);
		expect(refused).toMatchObject({ code: 'API_KEY_REFUSED' });
		expect((refused as Error).message).toBe(
			`${WHERE}: the application refused this service key (apiKeys.service.authorizeSystem is not configured)`,
		);
		expect((refused as { userId?: string }).userId).toBeUndefined();
		expect((await context.auth.apiKeys.listOwned(owner)).items).toEqual([]);
	});

	it('is refused when authorizeSystem answers false, with no userId', async () => {
		const context = setupService({ authorizeSystem: () => false });
		const refused = await rejection(
			context.auth.apiKeys.createServiceAsSystem(system, input),
		);
		expect(refused).toMatchObject({ code: 'API_KEY_REFUSED' });
		expect((refused as Error).message).toBe(
			`${WHERE}: the application refused this service key`,
		);
		expect((refused as { userId?: string }).userId).toBeUndefined();
		expect((await context.auth.apiKeys.listOwned(owner)).items).toEqual([]);
	});

	it('throws what authorizeSystem throws, writing nothing', async () => {
		const boom = new Error('policy down');
		const context = setupService({
			authorizeSystem: () => {
				throw boom;
			},
		});
		expect(
			await rejection(
				context.auth.apiKeys.createServiceAsSystem(system, input),
			),
		).toBe(boom);
		expect((await context.auth.apiKeys.listOwned(owner)).items).toEqual([]);
	});

	it('stops at maxActive with API_KEY_LIMIT naming the call', async () => {
		const context = setupService({ ...allow, maxActive: 1 });
		await context.auth.apiKeys.createServiceAsSystem(system, input);
		const refused = await rejection(
			context.auth.apiKeys.createServiceAsSystem(system, input),
		);
		expect(refused).toMatchObject({ code: 'API_KEY_LIMIT', maxActive: 1 });
		expect((refused as Error).message).toBe(
			`${WHERE}: the owner already holds 1 service keys — revoke one first`,
		);
		expect((await context.auth.apiKeys.listOwned(owner)).items).toHaveLength(1);
	});

	it('revokes the key a race inserted past maxActive', async () => {
		const base = createMemoryApiKeys();
		let racing = false;
		const keys: ApiKeyStore = {
			...base,
			listBoundApiKeys: base.listBoundApiKeys?.bind(base),
			revokeBoundApiKeys: base.revokeBoundApiKeys?.bind(base),
			findApiKey: base.findApiKey.bind(base),
			revokeApiKey: base.revokeApiKey.bind(base),
			insertApiKey: async (record) => {
				// A rival lands first, between the count and the insert.
				if (!racing) {
					racing = true;
					await context.auth.apiKeys.createServiceAsSystem(system, input);
				}
				return base.insertApiKey(record);
			},
		};
		const context = setupService({ ...allow, maxActive: 1, keys });
		const refused = await rejection(
			context.auth.apiKeys.createServiceAsSystem(system, input),
		);
		expect(refused).toMatchObject({ code: 'API_KEY_LIMIT' });
		expect((refused as Error).message).toContain(WHERE);
		const standing = (await context.auth.apiKeys.listOwned(owner)).items.filter(
			(key) => key.revokedAt === null,
		);
		expect(standing).toHaveLength(1);
	});

	it('refuses a bad input with API_KEY_INVALID, every message naming the call', async () => {
		const context = setupService({ ...allow, never: false });
		const make = (extra: Record<string, unknown>) =>
			rejection(
				context.auth.apiKeys.createServiceAsSystem(system, {
					...input,
					...extra,
				} as never),
			);
		const cases: [Record<string, unknown>, string][] = [
			[{ scopes: [] }, 'scopes'],
			[{ lifetime: 'never' }, 'lifetime'],
			[{ lifetime: undefined, expiresAt: new Date(0) }, 'expiresAt'],
			[{ lifetime: undefined }, 'lifetime'],
			[{ name: ' ' }, 'name'],
			[{ owner: { type: '' } }, 'owner'],
			[{ details: 'x' }, 'details'],
		];
		for (const [extra, field] of cases) {
			const refused = await make(extra);
			expect(refused).toMatchObject({ code: 'API_KEY_INVALID', field });
			expect((refused as Error).message.startsWith(`${WHERE}: `)).toBe(true);
		}
	});

	it('refuses a missing or empty actor with API_KEY_INVALID (field actor)', async () => {
		const context = setupService(allow);
		for (const bad of [{ actor: '' }, {}, null, { actor: 3 }]) {
			const refused = await rejection(
				context.auth.apiKeys.createServiceAsSystem(bad as never, input),
			);
			expect(refused).toMatchObject({
				code: 'API_KEY_INVALID',
				field: 'actor',
			});
			expect((refused as Error).message).toBe(
				`${WHERE}: system.actor must be a string of 1 to 200 characters naming the caller`,
			);
		}
	});
});
