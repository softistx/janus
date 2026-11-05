import { describe, expect, test } from 'bun:test';
import { calculatePKCECodeChallenge } from 'oauth4webapi';
import { approved, FLOW, rejection } from '../test/oidc-server';
import { credentials, ISSUER, useOidcFake } from './oidc.fixtures';

const { fake, state, provider, reasonOf } = useOidcFake();

describe('oidcProvider authorizationUrl', () => {
	test('asks for the code with PKCE S256, state and nonce', async () => {
		const url = await provider().authorizationUrl(FLOW);
		expect(`${url.origin}${url.pathname}`).toBe(`${ISSUER}/authorize`);
		const q = url.searchParams;
		expect(q.get('response_type')).toBe('code');
		expect(q.get('client_id')).toBe('client-1');
		expect(q.get('redirect_uri')).toBe(credentials.redirectUri);
		expect(q.get('scope')).toBe('openid email profile');
		expect(q.get('state')).toBe(FLOW.state);
		expect(q.get('nonce')).toBe(FLOW.nonce);
		expect(q.get('code_challenge_method')).toBe('S256');
		expect(q.get('code_challenge')).toBe(
			await calculatePKCECodeChallenge(FLOW.codeVerifier),
		);
		expect(url.toString()).not.toContain('secret-1');
		expect(url.toString()).not.toContain(FLOW.codeVerifier);
	});

	test('adds openid to scopes that lack it', async () => {
		const url = await provider({ scopes: ['email'] }).authorizationUrl(FLOW);
		expect(url.searchParams.get('scope')).toBe('openid email');
	});

	test('reads the discovery document once, and not again', async () => {
		const p = provider();
		await p.authorizationUrl(FLOW);
		await p.authorizationUrl(FLOW);
		await Promise.all([p.authorizationUrl(FLOW), p.authorizationUrl(FLOW)]);
		const reads = fake.calls.filter((c) =>
			c.path.endsWith('openid-configuration'),
		);
		expect(reads).toHaveLength(1);
	});

	test('does not keep a discovery failure', async () => {
		const p = provider();
		fake.offline = true;
		expect(await reasonOf(p.authorizationUrl(FLOW))).toBe('unreachable');
		fake.offline = false;
		await p.authorizationUrl(FLOW);
	});
});

describe('oidcProvider exchange', () => {
	test('answers the account the ID token describes', async () => {
		const identity = await provider().exchange({
			callback: approved(),
			...FLOW,
		});
		expect(identity).toEqual({
			accountId: 'account-1',
			email: 'ada@example.test',
			emailVerified: true,
			name: 'Ada Lovelace',
			picture: 'https://pictures.example.test/ada.png',
		});
	});

	test('redeems the code with the verifier and the registered redirect URI', async () => {
		await provider().exchange({ callback: approved(), ...FLOW });
		const token = fake.calls.find((c) => c.path === '/token');
		expect(token?.form.get('grant_type')).toBe('authorization_code');
		expect(token?.form.get('code')).toBe('good-code');
		expect(token?.form.get('code_verifier')).toBe(FLOW.codeVerifier);
		expect(token?.form.get('redirect_uri')).toBe(credentials.redirectUri);
		expect(token?.form.get('client_id')).toBe('client-1');
		expect(token?.form.get('client_secret')).toBe('secret-1');
	});

	test('an unverified or absent email_verified does not vouch for the e-mail', async () => {
		state.idp.claims = { email_verified: false };
		expect(
			(await provider().exchange({ callback: approved(), ...FLOW }))
				.emailVerified,
		).toBe(false);
		state.idp.claims = { email_verified: undefined };
		expect(
			(await provider().exchange({ callback: approved(), ...FLOW }))
				.emailVerified,
		).toBe(false);
	});

	test('no e-mail claim is email null and never verified', async () => {
		state.idp.claims = { email: undefined };
		const identity = await provider().exchange({
			callback: approved(),
			...FLOW,
		});
		expect(identity.email).toBeNull();
		expect(identity.emailVerified).toBe(false);
	});

	test('refuses an ID token of another issuer', async () => {
		state.idp.claims = { iss: 'https://evil.example.test' };
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
	});

	test('refuses an ID token for another client', async () => {
		state.idp.claims = { aud: 'client-2' };
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
	});

	test('refuses a wrong or missing nonce', async () => {
		state.idp.claims = { nonce: 'other' };
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
		state.idp.claims = { nonce: undefined };
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
	});

	test('refuses an expired ID token', async () => {
		state.idp.claims = { exp: Math.floor(Date.now() / 1000) - 3600 };
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
	});

	test('refuses a token response with no ID token', async () => {
		state.idp.tokenResponse = { access_token: 'a', token_type: 'Bearer' };
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
	});

	test("refuses a callback whose state is not the flow's", async () => {
		const callback = new URLSearchParams({ code: 'good-code', state: 'other' });
		expect(await reasonOf(provider().exchange({ callback, ...FLOW }))).toBe(
			'refused',
		);
		expect(fake.calls.some((c) => c.path === '/token')).toBe(false);
	});

	test('access_denied is denied, any other error is refused', async () => {
		const denied = new URLSearchParams({
			error: 'access_denied',
			state: FLOW.state,
		});
		expect(
			await reasonOf(provider().exchange({ callback: denied, ...FLOW })),
		).toBe('denied');
		const other = new URLSearchParams({
			error: 'server_error',
			state: FLOW.state,
		});
		expect(
			await reasonOf(provider().exchange({ callback: other, ...FLOW })),
		).toBe('refused');
	});

	test('a rejected code is refused', async () => {
		const callback = approved('stale-code');
		expect(await reasonOf(provider().exchange({ callback, ...FLOW }))).toBe(
			'refused',
		);
	});

	test('a provider that cannot be reached is unreachable', async () => {
		const p = provider();
		await p.authorizationUrl(FLOW);
		fake.offline = true;
		expect(await reasonOf(p.exchange({ callback: approved(), ...FLOW }))).toBe(
			'unreachable',
		);
	});

	test('keeps the secret out of what it throws', async () => {
		state.idp.claims = { aud: 'client-2' };
		const error = (await rejection(
			provider().exchange({ callback: approved(), ...FLOW }),
		)) as Error;
		expect(error.message).not.toContain('secret-1');
		expect(error.message).not.toContain('good-code');
	});
});
