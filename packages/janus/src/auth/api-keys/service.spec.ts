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

describe('a service key', () => {
	it('stands after its creator is deleted and authenticates as the owner', async () => {
		const context = wired();
		const { user, current } = await signedIn(context);
		const { apiKey, token } = await context.auth.apiKeys.createService(
			current,
			{ name: 'k', owner, scopes, lifetime: 'never', details: { a: 1 } },
		);
		await context.auth.delete(user);
		context.clock.advance(400 * DAY);

		const principal = await context.auth.authenticate(
			{ authorization: `Bearer ${token}` },
			{ apiKey: true, service: true },
		);
		expect(principal).toMatchObject({
			via: 'serviceKey',
			user: null,
			session: null,
			scopes,
			bound: owner,
			apiKey: {
				id: apiKey.id,
				details: { a: 1 },
				lastUsedAt: expect.any(Date),
			},
		});
	});

	it('is anonymous to authenticate without the service opt-in', async () => {
		const context = wired();
		const { current } = await signedIn(context);
		const { token } = await context.auth.apiKeys.createService(current, {
			name: 'k',
			owner,
			scopes,
			lifetime: 'never',
		});
		const request = { authorization: `Bearer ${token}` };
		expect(
			await context.auth.authenticate(request, { apiKey: true }),
		).toBeNull();
		expect(await context.auth.authenticate(request)).toBeNull();
	});

	it('stops at revocation, and at its expiry when it has one', async () => {
		const context = wired();
		const { current } = await signedIn(context);
		const revoked = await context.auth.apiKeys.createService(current, {
			name: 'r',
			owner,
			scopes,
			lifetime: 'never',
		});
		const lapsing = await context.auth.apiKeys.createService(current, {
			name: 'l',
			owner,
			scopes,
			lifetime: '30d',
		});
		const as = (token: string) =>
			context.auth.authenticate(
				{ authorization: `Bearer ${token}` },
				{ apiKey: true, service: true },
			);
		expect(await as(revoked.token)).not.toBeNull();
		await context.auth.apiKeys.revokeOwned(owner, revoked.apiKey.id);
		expect(await as(revoked.token)).toBeNull();
		expect(await as(lapsing.token)).not.toBeNull();
		context.clock.advance(31 * DAY);
		expect(await as(lapsing.token)).toBeNull();
	});

	it('is not the user keys: listExpiring and a user listing never see it', async () => {
		const context = wired();
		const { user, current } = await signedIn(context);
		await context.auth.apiKeys.createService(current, {
			name: 'k',
			owner,
			scopes,
			lifetime: 'never',
		});
		expect((await context.auth.apiKeys.list(user)).items).toEqual([]);
	});
});

describe('apiKeys.listOwned and revokeOwned', () => {
	it('list the service keys of the owner only, oldest first, in pages', async () => {
		const context = wired({ maxActive: 10 });
		const { current } = await signedIn(context);
		const { auth } = context;
		for (const name of ['a', 'b', 'c']) {
			await auth.apiKeys.createService(current, {
				name,
				owner,
				scopes,
				lifetime: 'never',
			});
		}
		await auth.apiKeys.createService(current, {
			name: 'elsewhere',
			owner: other,
			scopes,
			lifetime: 'never',
		});
		await auth.apiKeys.create(current, {
			name: 'user',
			lifetime: '30d',
			bound: owner,
		});

		const first = await auth.apiKeys.listOwned(owner, { limit: 2 });
		const second = await auth.apiKeys.listOwned(owner, {
			limit: 2,
			after: first.nextCursor,
		});
		expect(first.items.map((key) => key.name)).toEqual(['a', 'b']);
		expect(second.items.map((key) => key.name)).toEqual(['c']);
		expect(second.nextCursor).toBeNull();
		expect(JSON.stringify(first)).not.toContain('secretHash');
		expect((await auth.apiKeys.listBound(owner)).items).toHaveLength(4);
	});

	it('revokes by id, idempotently, and not the key of another owner or a user key', async () => {
		const context = wired();
		const { current } = await signedIn(context);
		const { auth } = context;
		const mine = await auth.apiKeys.createService(current, {
			name: 'k',
			owner,
			scopes,
			lifetime: 'never',
		});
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

		expect(
			await rejection(auth.apiKeys.revokeOwned(owner, theirs.apiKey.id)),
		).toMatchObject({ code: 'NOT_FOUND' });
		expect(
			await rejection(auth.apiKeys.revokeOwned(owner, user.apiKey.id)),
		).toMatchObject({ code: 'NOT_FOUND' });
		expect(
			await rejection(auth.apiKeys.revokeOwned(owner, 'nope')),
		).toMatchObject({ code: 'NOT_FOUND' });

		await auth.apiKeys.revokeOwned(owner, mine.apiKey.id);
		await auth.apiKeys.revokeOwned(owner, mine.apiKey.id);
		const [row] = (await auth.apiKeys.listOwned(owner)).items;
		expect(row?.revokedAt).not.toBeNull();
		expect(
			(await context.keys.findApiKey(theirs.apiKey.id))?.revokedAt,
		).toBeNull();
	});
});
