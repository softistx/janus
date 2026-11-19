import { describe, expect, it } from 'bun:test';
import { fixedClock } from '@softistx/janus';
import { passkeyResolvers } from './index';
import { adaWithTotp, LIST, setup } from './resolvers.fixtures';
import {
	adaWithPasskey,
	assertionFor,
	instanceOf,
	instanceWith,
	SIGN_IN,
	SIGN_IN_OPTIONS,
	yogaOf,
} from './sign-in.fixtures';

async function begin(ask: ReturnType<typeof yogaOf>) {
	const { body, headers } = await ask(SIGN_IN_OPTIONS);
	return { got: body.data?.['passkeySignInOptions'], headers };
}

describe('passkeyResolvers({ firstFactor: true }): signing in', () => {
	it('answers sign-in options as JSON text with a challenge and expiry, never cached', async () => {
		const auth = instanceOf();
		const ask = yogaOf({ auth, firstFactor: true }, auth);
		const { got, headers } = await begin(ask);
		expect(headers.get('cache-control')).toBe('no-store');
		expect(JSON.parse(got.options)).toMatchObject({
			challenge: got.challenge,
			rpId: 'example.test',
		});
		expect(new Date(got.expiresAt).getTime()).toBeGreaterThan(
			Date.UTC(2026, 10, 6),
		);
	});

	it('signs in with a passkey: session cookie set, token null, no credentials asked', async () => {
		const auth = instanceOf();
		const { user } = await adaWithPasskey(auth);
		const ask = yogaOf({ auth, firstFactor: true }, auth);
		const { got } = await begin(ask);
		const done = await ask(
			SIGN_IN,
			{},
			{
				c: got.challenge,
				a: assertionFor(got.challenge, 'cred-1', user.id),
			},
		);
		expect(done.body.errors).toBeUndefined();
		expect(done.body.data?.['passkeySignIn']).toMatchObject({
			token: null,
			method: null,
			userId: user.id,
			user: { email: 'ada@example.test' },
		});
		expect(done.cookies[0]).toStartWith(`${auth.cookie.name}=`);
	});

	it('answers the token and no cookie with answerToken, and tracks the device with device', async () => {
		const auth = instanceOf();
		const { user } = await adaWithPasskey(auth);
		const ask = yogaOf(
			{ auth, firstFactor: true, answerToken: true, device: true },
			auth,
		);
		const { got } = await begin(ask);
		const done = await ask(
			SIGN_IN,
			{},
			{
				c: got.challenge,
				a: assertionFor(got.challenge, 'cred-1', user.id),
			},
		);
		const signedIn = done.body.data?.['passkeySignIn'];
		expect(typeof signedIn.token).toBe('string');
		expect(signedIn.newDevice).toBe(true);
		expect(done.cookies.some((c) => c.startsWith(`${auth.cookie.name}=`))).toBe(
			false,
		);
		expect(done.cookies.length).toBe(1);
		expect(done.headers.get('cache-control')).toBe('no-store');
	});

	it('maps a refused assertion to CREDENTIALS_INVALID and a spent challenge to TOKEN_SPENT', async () => {
		const auth = instanceOf();
		const { user } = await adaWithPasskey(auth);
		const ask = yogaOf({ auth, firstFactor: true }, auth);
		const { got } = await begin(ask);
		const bad = await ask(
			SIGN_IN,
			{},
			{
				c: got.challenge,
				a: assertionFor('other', 'cred-1', user.id),
			},
		);
		expect(bad.status).toBe(401);
		expect(bad.body.errors?.[0]?.extensions?.['code']).toBe(
			'CREDENTIALS_INVALID',
		);
		expect(bad.cookies).toEqual([]);
		const again = await ask(
			SIGN_IN,
			{},
			{
				c: got.challenge,
				a: assertionFor(got.challenge, 'cred-1', user.id),
			},
		);
		expect(again.body.errors?.[0]?.extensions?.['code']).toBe('TOKEN_SPENT');
	});

	it('refuses an assertion that is not JSON with BAD_USER_INPUT before spending the challenge', async () => {
		const auth = instanceOf();
		const { user } = await adaWithPasskey(auth);
		const ask = yogaOf({ auth, firstFactor: true }, auth);
		const { got } = await begin(ask);
		const bad = await ask(SIGN_IN, {}, { c: got.challenge, a: 'nope' });
		expect(bad.status).toBe(400);
		expect(bad.body.errors?.[0]?.extensions?.['code']).toBe('BAD_USER_INPUT');
		const ok = await ask(
			SIGN_IN,
			{},
			{
				c: got.challenge,
				a: assertionFor(got.challenge, 'cred-1', user.id),
			},
		);
		expect(ok.body.errors).toBeUndefined();
	});

	it('signs in on an instance with no secondFactor', async () => {
		const auth = instanceWith(fixedClock(Date.UTC(2026, 10, 6)), false);
		const { user } = await adaWithPasskey(auth as never);
		const ask = yogaOf({ auth, firstFactor: true }, auth);
		const { got } = await begin(ask);
		const done = await ask(
			SIGN_IN,
			{},
			{
				c: got.challenge,
				a: assertionFor(got.challenge, 'cred-1', user.id),
			},
		);
		expect(done.body.errors).toBeUndefined();
		expect(done.body.data?.['passkeySignIn']).toMatchObject({
			userId: user.id,
		});
	});

	it('refuses confirmSecondFactorPasskey on an instance with no secondFactor', async () => {
		const auth = instanceWith(fixedClock(Date.UTC(2026, 10, 6)), false);
		const ask = yogaOf({ auth, firstFactor: true }, auth);
		const done = await ask(
			'mutation($c: String!, $a: String!) { confirmSecondFactorPasskey(challenge: $c, assertion: $a) { userId } }',
			{},
			{ c: 'x', a: '{}' },
		);
		expect(done.body.errors).toBeDefined();
	});

	it('is absent without firstFactor', () => {
		const auth = instanceOf();
		expect(passkeyResolvers({ auth }).Query).not.toHaveProperty(
			'passkeySignInOptions',
		);
		expect(passkeyResolvers({ auth }).Mutation).not.toHaveProperty(
			'passkeySignIn',
		);
	});

	it('wires at start-up for an instance whose janus() has passkeys, and fails the call when it has no firstFactor', async () => {
		const plain = setup().auth;
		const ask = yogaOf({ auth: plain, firstFactor: true }, plain);
		const { body } = await ask(SIGN_IN_OPTIONS);
		expect(body.data).toBeNull();
		expect(body.errors?.length).toBe(1);
	});
});

describe('passkeyResolvers: an auth instance chosen per request', () => {
	it('signs in on the instance the function chooses from the context', async () => {
		const clinic = instanceOf();
		const lab = instanceOf();
		const { user } = await adaWithPasskey(clinic);
		const byHost = (ctx: { host: string }) =>
			ctx.host === 'clinic' ? clinic : lab;
		const ask = yogaOf(
			{ auth: byHost, firstFactor: true },
			byHost,
			(request) => ({ host: request.headers.get('x-host') ?? 'lab' }),
		);
		const h = { 'x-host': 'clinic' };
		const { body } = await ask(SIGN_IN_OPTIONS, h);
		const got = body.data?.['passkeySignInOptions'];
		const done = await ask(SIGN_IN, h, {
			c: got.challenge,
			a: assertionFor(got.challenge, 'cred-1', user.id),
		});
		expect(done.body.errors).toBeUndefined();
		expect(done.cookies[0]).toStartWith(`${clinic.cookie.name}=`);
		// The other host's instance knows neither the challenge nor the passkey.
		const labs = await ask(
			SIGN_IN,
			{ 'x-host': 'lab' },
			{
				c: got.challenge,
				a: assertionFor(got.challenge, 'cred-1', user.id),
			},
		);
		expect(labs.body.errors?.[0]?.extensions?.['code']).toBe('TOKEN_UNKNOWN');
	});

	it('serves the management fields through the function too, and awaits an async one', async () => {
		const h = setup();
		const { cookie } = await adaWithTotp(h);
		const { auth } = h;
		const ask = yogaOf({ auth: async () => auth }, async () => auth);
		const listed = await ask(LIST, { cookie });
		expect(listed.body.errors).toBeUndefined();
		expect(listed.body.data?.['passkeys']).toEqual([]);
	});

	it('answers UNAUTHENTICATED when the function chooses no instance', async () => {
		const auth = instanceOf();
		const ask = yogaOf({ auth: () => null, firstFactor: true }, () => auth);
		const { status, body } = await ask(SIGN_IN_OPTIONS);
		expect(status).toBe(401);
		expect(body.errors?.[0]?.extensions?.['code']).toBe('UNAUTHENTICATED');
	});

	it('throws the wiring TypeError on the request when the chosen instance has no passkeys', async () => {
		const auth = instanceOf();
		const ask = yogaOf({ auth: () => ({}), firstFactor: true }, () => auth);
		const { body } = await ask(SIGN_IN_OPTIONS);
		expect(body.errors?.length).toBe(1);
	});
});
