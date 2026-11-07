import { describe, expect, it } from 'bun:test';
import { passkeyResolvers } from './index';
import {
	adaWithTotp,
	CONFIRM,
	cookieOf,
	email,
	LIST,
	OPTIONS,
	password,
	REGISTER,
	register,
	setup,
} from './resolvers.fixtures';

describe('passkeyResolvers: managing', () => {
	it('answers the options as a JSON string, with the challenge and its expiry', async () => {
		const h = setup();
		const { cookie } = await adaWithTotp(h);
		const { body } = await h.ask(OPTIONS, { cookie });
		const got = body.data?.['passkeyRegistrationOptions'];
		expect(JSON.parse(got.options)).toMatchObject({
			challenge: got.challenge,
			rpId: 'example.test',
		});
		expect(new Date(got.expiresAt).getTime()).toBeGreaterThan(
			h.clock.now().getTime(),
		);
	});

	it('registers a passkey and lists it, without a key or a counter', async () => {
		const h = setup();
		const { cookie } = await adaWithTotp(h);
		const done = await register(h, cookie, 'cred-1', 'Laptop');
		expect(done.body.data?.['registerPasskey']).toMatchObject({
			credentialId: 'cred-1',
			name: 'Laptop',
			transports: ['internal'],
			backupEligible: true,
			backedUp: false,
			lastUsedAt: null,
		});
		const listed = await h.ask(LIST, { cookie });
		expect(listed.body.data?.['passkeys']).toEqual([
			{ credentialId: 'cred-1', name: 'Laptop', lastUsedAt: null },
		]);
		expect(done.text).not.toContain('key-of');
	});

	it('renames and removes, answering whether it did', async () => {
		const h = setup();
		const { cookie } = await adaWithTotp(h);
		await register(h, cookie);
		const rename = `mutation($i: ID!, $n: String!) { renamePasskey(credentialId: $i, name: $n) }`;
		const remove = `mutation($i: ID!) { removePasskey(credentialId: $i) }`;
		const renamed = await h.ask(rename, { cookie }, { i: 'cred-1', n: 'Work' });
		expect(renamed.body.data?.['renamePasskey']).toBe(true);
		const other = await h.ask(rename, { cookie }, { i: 'nope', n: 'Work' });
		expect(other.body.data?.['renamePasskey']).toBe(false);
		expect(
			(await h.ask(LIST, { cookie })).body.data?.['passkeys'][0].name,
		).toBe('Work');
		const gone = await h.ask(remove, { cookie }, { i: 'cred-1' });
		expect(gone.body.data?.['removePasskey']).toBe(true);
		const again = await h.ask(remove, { cookie }, { i: 'cred-1' });
		expect(again.body.data?.['removePasskey']).toBe(false);
	});

	it('refuses an anonymous request with 401 on every field', async () => {
		const h = setup();
		for (const query of [
			LIST,
			OPTIONS,
			`mutation { registerPasskey(challenge: "c", response: "{}", name: "n") { name } }`,
			`mutation { renamePasskey(credentialId: "c", name: "n") }`,
			`mutation { removePasskey(credentialId: "c") }`,
		]) {
			const { status, body } = await h.ask(query);
			expect(status).toBe(401);
			expect(body.errors?.[0]?.extensions?.['code']).toBe('UNAUTHENTICATED');
		}
	});

	it('refuses options for a user without an active TOTP', async () => {
		const h = setup();
		await h.auth.signUp({ email, name: 'Ada', password });
		const first = await h.auth.signIn({ email, password });
		if (first.status !== 'signedIn') throw new Error('expected a session');
		const { status, body } = await h.ask(OPTIONS, {
			cookie: `${h.auth.cookie.name}=${first.token}`,
		});
		expect(body.errors?.[0]?.extensions?.['code']).toBe(
			'SECOND_FACTOR_NOT_ENROLLED',
		);
		expect(status).toBe(409);
	});

	it('rejects a response that is not JSON as BAD_USER_INPUT, 400, spending nothing', async () => {
		const h = setup();
		const { cookie } = await adaWithTotp(h);
		const options = await h.ask(OPTIONS, { cookie });
		const { challenge } =
			options.body.data?.['passkeyRegistrationOptions'] ?? {};
		const bad = await h.ask(
			REGISTER,
			{ cookie },
			{ c: challenge, r: '{not json', n: 'Laptop' },
		);
		expect(bad.status).toBe(400);
		expect(bad.body.errors?.[0]?.extensions?.['code']).toBe('BAD_USER_INPUT');
		const ok = await h.ask(
			REGISTER,
			{ cookie },
			{
				c: challenge,
				r: JSON.stringify({ challenge, credentialId: 'c' }),
				n: 'L',
			},
		);
		expect(ok.body.errors).toBeUndefined();
	});

	it('maps PASSKEY_INVALID (400, field), PASSKEY_TAKEN (409) and a spent challenge', async () => {
		const h = setup();
		const { cookie } = await adaWithTotp(h);
		const options = await h.ask(OPTIONS, { cookie });
		const { challenge } =
			options.body.data?.['passkeyRegistrationOptions'] ?? {};
		const response = JSON.stringify({ challenge, credentialId: 'c1' });

		const noName = await h.ask(
			REGISTER,
			{ cookie },
			{ c: challenge, r: response, n: '  ' },
		);
		expect(noName.status).toBe(400);
		expect(noName.body.errors?.[0]?.extensions).toMatchObject({
			code: 'PASSKEY_INVALID',
			field: 'name',
		});

		const wrong = await h.ask(
			REGISTER,
			{ cookie },
			{
				c: challenge,
				r: JSON.stringify({ challenge: 'other', credentialId: 'c1' }),
				n: 'L',
			},
		);
		expect(wrong.body.errors?.[0]?.extensions?.['code']).toBe(
			'PASSKEY_INVALID',
		);
		expect(JSON.stringify(wrong.body)).not.toContain('challenge"');

		const spent = await h.ask(
			REGISTER,
			{ cookie },
			{ c: challenge, r: response, n: 'L' },
		);
		expect(spent.body.errors?.[0]?.extensions?.['code']).toBe('TOKEN_SPENT');

		await register(h, cookie, 'c1');
		h.clock.advance(1_000);
		const taken = await register(h, cookie, 'c1');
		expect(taken.status).toBe(409);
		expect(taken.body.errors?.[0]?.extensions?.['code']).toBe('PASSKEY_TAKEN');
	});

	it('asks for a fresh proof to register once the session is stale', async () => {
		const h = setup();
		const { cookie } = await adaWithTotp(h);
		h.clock.advance(11 * 60_000);
		const stale = await register(h, cookie);
		expect(stale.status).toBe(403);
		expect(stale.body.errors?.[0]?.extensions?.['code']).toBe(
			'STEP_UP_REQUIRED',
		);
	});
});

describe('passkeyResolvers: removePasskey on a stale session', () => {
	it('asks for a fresh proof: STEP_UP_REQUIRED, 403, and keeps the passkey', async () => {
		const h = setup();
		const { cookie } = await adaWithTotp(h);
		await register(h, cookie);
		h.clock.advance(11 * 60_000);
		const stale = await h.ask(
			`mutation { removePasskey(credentialId: "cred-1") }`,
			{ cookie },
		);
		expect(stale.status).toBe(403);
		expect(stale.body.errors?.[0]?.extensions?.['code']).toBe(
			'STEP_UP_REQUIRED',
		);
		const listed = await h.ask(LIST, { cookie });
		expect(listed.body.data?.['passkeys']).toHaveLength(1);
	});
});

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
			user: { email },
		});
		expect(done.cookies[0]).toStartWith(`${h.auth.cookie.name}=`);
		expect(done.cookies[0]).toContain('HttpOnly');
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
});

describe('passkeyResolvers: wiring', () => {
	// A JavaScript caller, or a cast: what the types refuse still has a net.
	const bare = { authenticate: async () => null, cookie: {} } as never;

	it('refuses an auth without passkeys with a TypeError naming the call', () => {
		expect(() => passkeyResolvers({ auth: bare })).toThrow(
			/passkeyResolvers\(\): auth has no passkeys/,
		);
	});

	it('refuses a user type that carries no passkeys', () => {
		expect(() => passkeyResolvers({ auth: bare, type: 'staff' })).toThrow(
			/passkeyResolvers\(\): auth\.staff has no passkeys/,
		);
	});
});
