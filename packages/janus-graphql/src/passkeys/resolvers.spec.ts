import { describe, expect, it } from 'bun:test';
import { passkeyResolvers } from './index';
import {
	adaWithTotp,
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
		const { body, headers } = await h.ask(OPTIONS, { cookie });
		const got = body.data?.['passkeyRegistrationOptions'];
		expect(headers.get('cache-control')).toBe('no-store');
		expect(JSON.parse(got.options)).toMatchObject({
			challenge: got.challenge,
			rpId: 'example.test',
		});
		expect(new Date(got.expiresAt).getTime()).toBeGreaterThan(
			h.clock.now().getTime(),
		);
	});

	it('answers the options for a context with no request, and throws nothing', async () => {
		const h = setup();
		const { user } = await adaWithTotp(h);
		const resolvers = passkeyResolvers({ auth: h.auth });
		const got = await resolvers.Query.passkeyRegistrationOptions(null, {}, {
			janus: { user: async () => user },
		} as never);
		expect(got.challenge.length).toBeGreaterThan(20);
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
		const created = await h.auth.signUp({ email, name: 'Ada', password });
		await h.auth.verifyEmail.confirm(
			(await h.auth.verifyEmail.send(created.user)).token,
		);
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
