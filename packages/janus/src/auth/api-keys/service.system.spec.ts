import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { setupService } from './api-keys.fixtures';

const owner = { type: 'account', id: 'a1' };
const system = { actor: 'cli:provision' };
const scopes = ['mail:send'];

describe('apiKeys.createServiceAsSystem', () => {
	it('makes a service key with no session, no user and no member creator', async () => {
		const context = setupService();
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

	it('asks service.authorize with the actor, type "system" and system: true', async () => {
		const seen: unknown[] = [];
		const context = setupService({
			authorize: (request) => {
				seen.push(request);
				return true;
			},
		});
		await context.auth.apiKeys.createServiceAsSystem(system, {
			name: 'k',
			owner,
			scopes,
			lifetime: '30d',
		});
		expect(seen).toEqual([
			{
				user: { id: 'cli:provision', type: 'system' },
				owner,
				scopes,
				system: true,
			},
		]);
	});

	it('refuses with API_KEY_REFUSED when authorize answers false, writing nothing', async () => {
		const context = setupService({ authorize: (r) => r.system !== true });
		const refused = await rejection(
			context.auth.apiKeys.createServiceAsSystem(system, {
				name: 'k',
				owner,
				scopes,
				lifetime: '30d',
			}),
		);
		expect(refused).toMatchObject({ code: 'API_KEY_REFUSED' });
		expect((await context.auth.apiKeys.listOwned(owner)).items).toEqual([]);
	});

	it('stops at maxActive with API_KEY_LIMIT, as createService does', async () => {
		const context = setupService({ maxActive: 1 });
		const input = { name: 'k', owner, scopes, lifetime: '30d' } as const;
		await context.auth.apiKeys.createServiceAsSystem(system, input);
		const refused = await rejection(
			context.auth.apiKeys.createServiceAsSystem(system, input),
		);
		expect(refused).toMatchObject({ code: 'API_KEY_LIMIT', maxActive: 1 });
		expect((await context.auth.apiKeys.listOwned(owner)).items).toHaveLength(1);
	});

	it('checks the input like createService: scopes, expiry, name, owner, details', async () => {
		const context = setupService({ never: false });
		const make = (extra: Record<string, unknown>) =>
			rejection(
				context.auth.apiKeys.createServiceAsSystem(system, {
					name: 'k',
					owner,
					scopes,
					lifetime: '30d',
					...extra,
				} as never),
			);
		expect(await make({ scopes: [] })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'scopes',
		});
		expect(await make({ lifetime: 'never' })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'lifetime',
		});
		expect(
			await make({ lifetime: undefined, expiresAt: new Date(0) }),
		).toMatchObject({ code: 'API_KEY_INVALID', field: 'expiresAt' });
		expect(await make({ name: ' ' })).toMatchObject({ field: 'name' });
		expect(await make({ owner: { type: '' } })).toMatchObject({
			field: 'owner',
		});
		expect(await make({ details: 'x' })).toMatchObject({ field: 'details' });
	});

	it('refuses a missing or empty actor with API_KEY_INVALID (field actor)', async () => {
		const context = setupService();
		for (const bad of [{ actor: '' }, {}, null, { actor: 3 }]) {
			const refused = await rejection(
				context.auth.apiKeys.createServiceAsSystem(bad as never, {
					name: 'k',
					owner,
					scopes,
					lifetime: '30d',
				}),
			);
			expect(refused).toMatchObject({
				code: 'API_KEY_INVALID',
				field: 'actor',
			});
		}
	});
});
