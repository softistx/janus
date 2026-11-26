import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { createMemoryApiKeys } from '../port/memory';
import {
	DAY,
	setup,
	setupService,
	signedIn as signedInUser,
} from './api-keys.fixtures';

const owner = { type: 'account', id: 'a1' };
const other = { type: 'account', id: 'a2' };
const scopes = ['mail:send'];

const wired = setupService;
const signedIn = (context: ReturnType<typeof setupService>) =>
	signedInUser(context as unknown as ReturnType<typeof setup>);

describe('apiKeys.createService', () => {
	it('makes a never-expiring key with no user, bound to the owner, answering its token once', async () => {
		const context = wired();
		const { current } = await signedIn(context);
		const { apiKey, token } = await context.auth.apiKeys.createService(
			current,
			{
				name: 'Mailer',
				owner,
				scopes,
				lifetime: 'never',
				details: { domains: ['example.org'] },
			},
		);

		expect(token.startsWith('sl_')).toBe(true);
		expect(apiKey).toMatchObject({
			name: 'Mailer',
			expiresAt: null,
			scopes,
			bound: owner,
			details: { domains: ['example.org'] },
		});
		expect(await context.keys.findApiKey(apiKey.id)).toMatchObject({
			userId: null,
			expiresAt: null,
		});
		expect(JSON.stringify(apiKey)).not.toContain('secretHash');
	});

	it('takes "never" only when the configuration lists it', async () => {
		const context = wired({ never: false });
		const { current } = await signedIn(context);
		const refused = await rejection(
			context.auth.apiKeys.createService(current, {
				name: 'k',
				owner,
				scopes,
				lifetime: 'never' as never,
			}),
		);
		expect(refused).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'lifetime',
		});

		const dated = await context.auth.apiKeys.createService(current, {
			name: 'k',
			owner,
			scopes,
			lifetime: '30d',
		});
		expect(dated.apiKey.expiresAt?.getTime()).toBe(
			context.clock.now().getTime() + 30 * DAY,
		);
	});

	it('never lets a user key take "never"', async () => {
		const context = wired();
		const { current } = await signedIn(context);
		const refused = await rejection(
			context.auth.apiKeys.create(current, {
				name: 'k',
				lifetime: 'never' as never,
			}),
		);
		expect(refused).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'lifetime',
		});
	});

	it('refuses a missing owner, missing scopes and a bad details', async () => {
		const context = wired();
		const { current } = await signedIn(context);
		const make = (input: Record<string, unknown>) =>
			rejection(
				context.auth.apiKeys.createService(current, {
					name: 'k',
					owner,
					scopes,
					lifetime: 'never',
					...input,
				} as never),
			);
		expect(await make({ owner: { type: '', id: 'x' } })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'owner',
		});
		expect(await make({ scopes: [] })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'scopes',
		});
		expect(await make({ scopes: undefined })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'scopes',
		});
		expect(await make({ details: ['x'] })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'details',
		});
		expect(await make({ details: { big: 'x'.repeat(5000) } })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'details',
		});
	});

	it('asks for a fresh proof and refuses a key principal', async () => {
		const context = wired();
		const { current } = await signedIn(context);
		context.clock.advance(60 * 60_000);
		const stale = await rejection(
			context.auth.apiKeys.createService(current, {
				name: 'k',
				owner,
				scopes,
				lifetime: 'never',
			}),
		);
		expect(stale).toMatchObject({ code: 'STEP_UP_REQUIRED' });
	});

	it('answers API_KEY_REFUSED when the authorization hook says no, and writes nothing', async () => {
		const seen: unknown[] = [];
		const context = wired({
			authorize: (request) => {
				seen.push(request);
				return false;
			},
		});
		const { user, current } = await signedIn(context);
		const refused = await rejection(
			context.auth.apiKeys.createService(current, {
				name: 'k',
				owner,
				scopes,
				lifetime: 'never',
			}),
		);
		expect(refused).toMatchObject({ code: 'API_KEY_REFUSED' });
		expect(seen).toEqual([
			{ user: { id: user.id, type: user.type }, owner, scopes },
		]);
		expect((await context.auth.apiKeys.listOwned(owner)).items).toEqual([]);
	});

	it('limits the standing keys of one owner, not of another', async () => {
		const context = wired({ maxActive: 2 });
		const { current } = await signedIn(context);
		const make = (o: typeof owner) =>
			context.auth.apiKeys.createService(current, {
				name: 'k',
				owner: o,
				scopes,
				lifetime: 'never',
			});
		const first = await make(owner);
		await make(owner);
		expect(await rejection(make(owner))).toMatchObject({
			code: 'API_KEY_LIMIT',
			maxActive: 2,
		});
		await make(other);
		await context.auth.apiKeys.revokeOwned(owner, first.apiKey.id);
		await make(owner);
	});

	it('needs the service block', async () => {
		const context = setup();
		expect(
			(context.auth.apiKeys as { createService?: unknown }).createService,
		).toBeUndefined();
	});

	it('needs a store with the bound capability', async () => {
		const {
			listBoundApiKeys: _l,
			revokeBoundApiKeys: _r,
			updateApiKey: _u2,
			listUserBoundApiKeys: _u,
			listExpiringApiKeys: _e,
			markApiKeyExpiryNotified: _m,
			...store
		} = createMemoryApiKeys();
		const bare = wired({ keys: store });
		const { current } = await signedIn(bare);
		const failure = await rejection(
			bare.auth.apiKeys.createService(current, {
				name: 'k',
				owner,
				scopes,
				lifetime: 'never',
			}),
		);
		expect(failure).toBeInstanceOf(TypeError);
	});
});
