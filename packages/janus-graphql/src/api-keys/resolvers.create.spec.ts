import { describe, expect, it } from 'bun:test';
import { denial } from '../errors';
import {
	CREATE,
	codeOf,
	created,
	LIFETIMES,
	serviceKeyMade,
	setup,
	signedUp,
	WORKSPACE,
} from './resolvers.fixtures';
import { API_KEY_LIMITS } from './shape';

describe('createApiKey', () => {
	it('creates a key bound to the asked object, with its scopes, and answers the secret once, no-store', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const done = await h.ask(
			CREATE,
			{ n: 'Claude', d: 30, s: ['mcp:read'], b: WORKSPACE },
			ada.as,
		);
		expect(done.status).toBe(200);
		expect(done.headers.get('cache-control')).toContain('no-store');
		const out = done.body.data?.['createApiKey'];
		expect(out.secret).toStartWith('sl_');
		expect(out.apiKey).toMatchObject({
			userId: ada.user.id,
			name: 'Claude',
			scopes: ['mcp:read'],
			bound: { type: 'workspace', id: WORKSPACE },
			status: 'ACTIVE',
			lastUsedAt: null,
			revokedAt: null,
		});
		expect(out.secret).toStartWith(out.apiKey.prefix.replace('…', ''));
		const days =
			(Date.parse(out.apiKey.expiresAt) - Date.parse(out.apiKey.createdAt)) /
			86_400_000;
		expect(days).toBe(30);
		const current = await h.auth.authenticate(
			{ authorization: `Bearer ${out.secret}` },
			{ apiKey: true },
		);
		expect(current?.via).toBe('apiKey');
	});

	it('takes the default lifetime when lifetimeDays is absent, and makes an unscoped key without scopes', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const done = await h.ask(CREATE, { n: 'CLI', b: WORKSPACE }, ada.as);
		const key = done.body.data?.['createApiKey'].apiKey;
		expect(key.scopes).toBeNull();
		expect(
			(Date.parse(key.expiresAt) - Date.parse(key.createdAt)) / 86_400_000,
		).toBe(90);
	});

	it('tells authorize.create who asks, about which object, and what for', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		await created(h, ada.as, { n: 'CLI', s: ['mcp:read'], b: WORKSPACE });
		expect(h.asked).toEqual([
			{
				hook: 'create',
				subject: {
					user: expect.objectContaining({ id: ada.user.id }),
					bound: { type: 'workspace', id: WORKSPACE },
					input: { name: 'CLI', lifetimeDays: 90, scopes: ['mcp:read'] },
				},
			},
		]);
	});

	it('answers NOT_FOUND when authorize.create refuses, with nothing created', async () => {
		const h = setup({ authorize: { create: () => false } });
		const ada = await signedUp(h, 'ada@example.test');
		const done = await h.ask(CREATE, { n: 'CLI', b: WORKSPACE }, ada.as);
		expect(codeOf(done.body)).toBe('NOT_FOUND');
		expect((await h.auth.apiKeys.list(ada.user)).items).toHaveLength(0);
	});

	it('answers the GraphQLError authorize.create throws (a scope beyond the role)', async () => {
		const h = setup({
			authorize: {
				create: ({ input }) => {
					if (input.scopes?.includes('mcp:write')) throw denial('FORBIDDEN');
					return true;
				},
			},
		});
		const ada = await signedUp(h, 'ada@example.test');
		const done = await h.ask(
			CREATE,
			{ n: 'CLI', s: ['mcp:write'], b: WORKSPACE },
			ada.as,
		);
		expect(done.status).toBe(403);
		expect(codeOf(done.body)).toBe('FORBIDDEN');
	});

	it('answers NOT_FOUND for a boundTo the bound hook names no object for, before authorize', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const done = await h.ask(CREATE, { n: 'CLI', b: 'nope' }, ada.as);
		expect(codeOf(done.body)).toBe('NOT_FOUND');
		expect(h.asked).toEqual([]);
	});

	it('answers NOT_FOUND for any boundTo when keys are not bound, and makes unbound keys without one', async () => {
		const h = setup({ binds: false });
		const ada = await signedUp(h, 'ada@example.test');
		const refused = await h.ask(CREATE, { n: 'CLI', b: WORKSPACE }, ada.as);
		expect(codeOf(refused.body)).toBe('NOT_FOUND');
		const done = await h.ask(CREATE, { n: 'CLI' }, ada.as);
		expect(done.body.data?.['createApiKey'].apiKey.bound).toBeNull();
	});

	it('refuses a lifetimeDays that is not offered (BAD_USER_INPUT, field), before authorize', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const done = await h.ask(CREATE, { n: 'CLI', d: 7, b: WORKSPACE }, ada.as);
		expect(done.status).toBe(400);
		expect(done.body.errors?.[0]?.extensions).toMatchObject({
			code: 'BAD_USER_INPUT',
			field: 'lifetimeDays',
		});
		expect(h.asked).toEqual([]);
	});

	it('refuses a name, scopes or boundTo over their maximum (BAD_USER_INPUT, field), before authorize', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const cases = [
			[{ n: 'x'.repeat(API_KEY_LIMITS.name + 1), b: WORKSPACE }, 'name'],
			[
				{
					n: 'CLI',
					s: Array.from(
						{ length: API_KEY_LIMITS.scopes + 1 },
						(_, i) => `s${i}`,
					),
					b: WORKSPACE,
				},
				'scopes',
			],
			[
				{ n: 'CLI', s: ['s'.repeat(API_KEY_LIMITS.scope + 1)], b: WORKSPACE },
				'scopes',
			],
			[{ n: 'CLI', b: 'w'.repeat(API_KEY_LIMITS.boundTo + 1) }, 'boundTo'],
			[{ n: 'CLI', b: '' }, 'boundTo'],
		] as const;
		for (const [variables, field] of cases) {
			const done = await h.ask(CREATE, variables, ada.as);
			expect(done.body.errors?.[0]?.extensions).toMatchObject({
				code: 'BAD_USER_INPUT',
				field,
			});
		}
		expect(h.asked).toEqual([]);
	});

	it('keeps a key at each maximum: the limits mirror the core, never under it', async () => {
		const h = setup({
			resolvers: {
				bound: (id) => (id === null ? null : { type: 'workspace', id }),
			},
		});
		const ada = await signedUp(h, 'ada@example.test');
		const done = await h.ask(
			CREATE,
			{
				n: 'x'.repeat(API_KEY_LIMITS.name),
				s: Array.from({ length: API_KEY_LIMITS.scopes }, (_, i) =>
					`${i}`.padEnd(API_KEY_LIMITS.scope, 's'),
				),
				b: 'w'.repeat(API_KEY_LIMITS.boundTo),
			},
			ada.as,
		);
		expect(done.body.errors).toBeUndefined();
	});

	it('answers a lifetime offered here but not by janus() as API_KEY_INVALID on lifetimeDays', async () => {
		const h = setup({
			resolvers: { lifetimes: { days: [7, 90], default: 90 } },
		});
		const ada = await signedUp(h, 'ada@example.test');
		const done = await h.ask(CREATE, { n: 'CLI', d: 7, b: WORKSPACE }, ada.as);
		expect(done.body.errors?.[0]?.extensions).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'lifetimeDays',
		});
	});

	it("answers the core's API_KEY_INVALID for an empty name, and API_KEY_LIMIT past maxActive", async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const empty = await h.ask(CREATE, { n: '  ', b: WORKSPACE }, ada.as);
		expect(empty.body.errors?.[0]?.extensions).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'name',
		});
		for (let i = 0; i < 3; i++) await created(h, ada.as);
		const full = await h.ask(CREATE, { n: 'CLI', b: WORKSPACE }, ada.as);
		expect(full.status).toBe(409);
		expect(full.body.errors?.[0]?.extensions).toMatchObject({
			code: 'API_KEY_LIMIT',
			maxActive: 3,
		});
	});

	it('answers STEP_UP_REQUIRED for a stale session, and for a request signed by a key', async () => {
		const h = setup({ apiKey: true });
		const ada = await signedUp(h, 'ada@example.test');
		const key = await created(h, ada.as);
		const byKey = await h.ask(
			CREATE,
			{ n: 'CLI', b: WORKSPACE },
			{ authorization: `Bearer ${key.secret}` },
		);
		expect(codeOf(byKey.body)).toBe('STEP_UP_REQUIRED');
		h.clock.advance(60 * 60 * 1000);
		const stale = await h.ask(CREATE, { n: 'CLI', b: WORKSPACE }, ada.as);
		expect(codeOf(stale.body)).toBe('STEP_UP_REQUIRED');
	});

	it('answers UNAUTHENTICATED for an anonymous request', async () => {
		const h = setup();
		const done = await h.ask(CREATE, { n: 'CLI', b: WORKSPACE });
		expect(codeOf(done.body)).toBe('UNAUTHENTICATED');
	});
});

describe('apiKeyLifetimes', () => {
	it('answers the offered lifetimes and the default to a signed-in user', async () => {
		const h = setup();
		const ada = await signedUp(h, 'ada@example.test');
		const done = await h.ask(LIFETIMES, {}, ada.as);
		expect(done.body.data?.['apiKeyLifetimes']).toEqual({
			days: [30, 90, 365],
			default: 90,
		});
		const anonymous = await h.ask(LIFETIMES);
		expect(codeOf(anonymous.body)).toBe('UNAUTHENTICATED');
	});

	it('answers FORBIDDEN, reason serviceKey, to a service key: it has no user to own a key', async () => {
		const h = setup({ apiKey: 'service' });
		const ada = await signedUp(h, 'ada@example.test');
		const made = await serviceKeyMade(h, ada.as);
		const done = await h.ask(
			CREATE,
			{ n: 'x', d: 30, b: WORKSPACE },
			{ authorization: `Bearer ${made.token}` },
		);
		expect(codeOf(done.body)).toBe('FORBIDDEN');
		expect(done.body.errors?.[0]?.extensions?.['reason']).toBe('serviceKey');
	});
});
