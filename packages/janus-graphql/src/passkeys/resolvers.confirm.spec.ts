import { describe, expect, it } from 'bun:test';
import { GraphQLError } from 'graphql';
import {
	adaWithTotp,
	CONFIRM,
	cookieOf,
	email,
	LIST,
	password,
	register,
	setup,
} from './resolvers.fixtures';

describe('passkeyResolvers: confirmSecondFactorPasskey', () => {
	async function challenged(h: ReturnType<typeof setup>) {
		const { cookie } = await adaWithTotp(h);
		await register(h, cookie);
		const result = await h.auth.signIn({ email, password });
		if (result.status !== 'secondFactor')
			throw new Error('expected a challenge');
		return result;
	}
	const assertion = (
		result: { passkeyOptions?: Readonly<Record<string, unknown>> },
		extra: Record<string, unknown> = {},
	) =>
		JSON.stringify({
			id: 'cred-1',
			challenge: String(result.passkeyOptions?.['challenge']),
			...extra,
		});

	it('opens the session: a cookie, and the user for a field of your own', async () => {
		const h = setup();
		const result = await challenged(h);
		const done = await h.ask(
			CONFIRM,
			{},
			{ c: result.challenge, a: assertion(result) },
		);
		expect(done.body.errors).toBeUndefined();
		expect(done.body.data?.['confirmSecondFactorPasskey']).toMatchObject({
			token: null,
			newDevice: false,
			method: 'passkey',
			user: { email },
		});
		expect(done.cookies[0]).toStartWith(`${h.auth.cookie.name}=`);
		expect(done.cookies[0]).toContain('HttpOnly');
		expect(done.headers.get('cache-control')).toBeNull();
		const listed = await h.ask(LIST, { cookie: cookieOf(done.cookies) });
		expect(listed.body.data?.['passkeys'][0].lastUsedAt).not.toBeNull();
	});

	it('answers the token and sets no session cookie with answerToken', async () => {
		const h = setup({ answerToken: true });
		const result = await challenged(h);
		const done = await h.ask(
			CONFIRM,
			{},
			{ c: result.challenge, a: assertion(result) },
		);
		const token = done.body.data?.['confirmSecondFactorPasskey'].token;
		expect(token.length).toBeGreaterThan(20);
		expect(done.headers.get('cache-control')).toBe('no-store');
		expect(
			done.cookies.filter((c) => c.startsWith(h.auth.cookie.name)),
		).toEqual([]);
		const me = await h.ask(LIST, { authorization: `Bearer ${token}` });
		expect(me.body.errors).toBeUndefined();
	});

	it('tracks the device with device: true, and sets its cookie', async () => {
		const h = setup({ device: true });
		const result = await challenged(h);
		const done = await h.ask(
			CONFIRM,
			{},
			{ c: result.challenge, a: assertion(result) },
		);
		expect(done.cookies.some((c) => c.startsWith('janus-device='))).toBe(true);
		expect(done.body.data?.['confirmSecondFactorPasskey'].newDevice).toBe(true);
	});

	it('refuses a wrong assertion as CODE_INVALID, 401, with attemptsLeft', async () => {
		const h = setup();
		const result = await challenged(h);
		const bad = await h.ask(
			CONFIRM,
			{},
			{
				c: result.challenge,
				a: JSON.stringify({ id: 'cred-1', challenge: 'x' }),
			},
		);
		expect(bad.status).toBe(401);
		expect(bad.body.errors?.[0]?.extensions).toMatchObject({
			code: 'CODE_INVALID',
			attemptsLeft: 4,
		});
		expect(bad.cookies).toEqual([]);
	});

	it('refuses an unknown challenge as TOKEN_UNKNOWN and a non-JSON assertion as BAD_USER_INPUT', async () => {
		const h = setup();
		const result = await challenged(h);
		const unknown = await h.ask(
			CONFIRM,
			{},
			{ c: 'nope', a: assertion(result) },
		);
		expect(unknown.body.errors?.[0]?.extensions?.['code']).toBe(
			'TOKEN_UNKNOWN',
		);
		const bad = await h.ask(
			CONFIRM,
			{},
			{ c: result.challenge, a: 'not json' },
		);
		expect(bad.status).toBe(400);
		expect(bad.body.errors?.[0]?.extensions?.['code']).toBe('BAD_USER_INPUT');
	});

	it('runs signInGuard with the user and the context, and signs in when it passes', async () => {
		let seen: { email: string; hasRequest: boolean } | undefined;
		const h = setup({
			signInGuard: (user, ctx) => {
				seen = {
					email: (user as unknown as { email: string }).email,
					hasRequest: (ctx as { request?: unknown }).request instanceof Request,
				};
			},
		});
		const result = await challenged(h);
		const done = await h.ask(
			CONFIRM,
			{},
			{ c: result.challenge, a: assertion(result) },
		);
		expect(seen).toEqual({ email, hasRequest: true });
		expect(done.body.errors).toBeUndefined();
		expect(done.cookies[0]).toContain('=');
	});

	it('refuses with signInGuard before any session, cookie or device token', async () => {
		const h = setup({
			device: true,
			signInGuard: async () => {
				throw new GraphQLError('Use SSO', {
					extensions: { code: 'SSO_REQUIRED' },
				});
			},
		});
		const result = await challenged(h);
		const done = await h.ask(
			CONFIRM,
			{},
			{ c: result.challenge, a: assertion(result) },
		);
		expect(done.body.errors?.[0]?.extensions?.['code']).toBe('SSO_REQUIRED');
		expect(done.cookies).toEqual([]);
	});
});
