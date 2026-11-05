import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { inspect } from 'node:util';
import { SocialError } from '@softistx/janus';
import { calculatePKCECodeChallenge } from 'oauth4webapi';
import { json, startFake } from './fake-provider.fixtures';
import { oidcProvider } from './oidc';
import {
	approved,
	FLOW,
	type OidcServer,
	rejection,
	serveOidc,
} from './oidc-server.fixtures';

const HOST = 'idp.example.test';
const ISSUER = `https://${HOST}`;
const credentials = {
	clientId: 'client-1',
	clientSecret: 'secret-1',
	redirectUri: 'https://app.example.test/callback',
};

const fake = startFake();
afterAll(() => fake.close());

let idp: OidcServer;
beforeEach(() => {
	fake.offline = false;
	fake.calls.length = 0;
	idp = serveOidc(fake, { host: HOST, issuer: ISSUER, clientId: 'client-1' });
});

function provider(extra: Partial<Parameters<typeof oidcProvider>[0]> = {}) {
	return oidcProvider({
		...credentials,
		issuer: ISSUER,
		fetch: fake.fetch,
		...extra,
	});
}

/** The reason a failed exchange carries, after checking it is a PROVIDER_ERROR. */
async function reasonOf(run: Promise<unknown>): Promise<string | undefined> {
	const error = await rejection(run);
	expect(error).toBeInstanceOf(SocialError);
	expect((error as SocialError).code).toBe('PROVIDER_ERROR');
	return (error as SocialError).reason;
}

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
		idp.claims = { email_verified: false };
		expect(
			(await provider().exchange({ callback: approved(), ...FLOW }))
				.emailVerified,
		).toBe(false);
		idp.claims = { email_verified: undefined };
		expect(
			(await provider().exchange({ callback: approved(), ...FLOW }))
				.emailVerified,
		).toBe(false);
	});

	test('no e-mail claim is email null and never verified', async () => {
		idp.claims = { email: undefined };
		const identity = await provider().exchange({
			callback: approved(),
			...FLOW,
		});
		expect(identity.email).toBeNull();
		expect(identity.emailVerified).toBe(false);
	});

	test('refuses an ID token of another issuer', async () => {
		idp.claims = { iss: 'https://evil.example.test' };
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
	});

	test('refuses an ID token for another client', async () => {
		idp.claims = { aud: 'client-2' };
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
	});

	test('refuses a wrong or missing nonce', async () => {
		idp.claims = { nonce: 'other' };
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
		idp.claims = { nonce: undefined };
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
	});

	test('refuses an expired ID token', async () => {
		idp.claims = { exp: Math.floor(Date.now() / 1000) - 3600 };
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
	});

	test('refuses a token response with no ID token', async () => {
		idp.tokenResponse = { access_token: 'a', token_type: 'Bearer' };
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
		idp.claims = { aud: 'client-2' };
		const error = (await rejection(
			provider().exchange({ callback: approved(), ...FLOW }),
		)) as Error;
		expect(error.message).not.toContain('secret-1');
		expect(error.message).not.toContain('good-code');
	});
});

describe('oidcProvider wiring', () => {
	const bad = (patch: Record<string, unknown>) =>
		expect(() =>
			oidcProvider({ ...credentials, issuer: ISSUER, ...patch } as never),
		);

	test('refuses an issuer that is not https', () => {
		bad({ issuer: 'http://idp.example.test' }).toThrow(TypeError);
		bad({ issuer: 'idp' }).toThrow(TypeError);
	});

	test('refuses missing credentials and a redirect URI that is not https', () => {
		bad({ clientId: '' }).toThrow(TypeError);
		bad({ clientSecret: undefined }).toThrow(TypeError);
		bad({ redirectUri: 'http://app.example.test/cb' }).toThrow(TypeError);
		bad({ scopes: ['a b'] }).toThrow(TypeError);
	});

	test('accepts http on a loopback redirect URI', () => {
		bad({ redirectUri: 'http://localhost:3000/cb' }).not.toThrow();
	});

	test('names the option and never the value', () => {
		try {
			oidcProvider({ ...credentials, clientSecret: '', issuer: ISSUER });
		} catch (error) {
			expect((error as Error).message).toContain('clientSecret');
		}
		try {
			oidcProvider({
				...credentials,
				issuer: 'http://leak.example.test/secret-path',
			});
		} catch (error) {
			expect((error as Error).message).not.toContain('secret-path');
		}
	});
});

describe('oidcProvider RFC 9207 and the authorization endpoint', () => {
	function withIss(): ReturnType<typeof provider> {
		serveOidc(fake, {
			host: HOST,
			issuer: ISSUER,
			clientId: 'client-1',
			issParameter: true,
		});
		return provider();
	}

	test('a server that advertises iss needs it in the callback', async () => {
		const p = withIss();
		expect(await reasonOf(p.exchange({ callback: approved(), ...FLOW }))).toBe(
			'refused',
		);
		const wrong = approved();
		wrong.set('iss', 'https://evil.example.test');
		expect(await reasonOf(p.exchange({ callback: wrong, ...FLOW }))).toBe(
			'refused',
		);
		const right = approved();
		right.set('iss', ISSUER);
		expect((await p.exchange({ callback: right, ...FLOW })).accountId).toBe(
			'account-1',
		);
	});

	test('refuses an authorization endpoint that is not https, and drops response_mode', async () => {
		fake.on(HOST, '/.well-known/openid-configuration', () =>
			json({
				issuer: ISSUER,
				authorization_endpoint: 'http://idp.example.test/authorize',
				token_endpoint: `${ISSUER}/token`,
			}),
		);
		expect(await reasonOf(provider().authorizationUrl(FLOW))).toBe('refused');
		fake.on(HOST, '/.well-known/openid-configuration', () =>
			json({
				issuer: ISSUER,
				authorization_endpoint: `${ISSUER}/authorize?response_mode=form_post`,
				token_endpoint: `${ISSUER}/token`,
			}),
		);
		const url = await provider().authorizationUrl(FLOW);
		expect(url.searchParams.has('response_mode')).toBe(false);
	});
});

describe('oidcProvider keeps nothing of what the provider sent', () => {
	test('a token response oauth4webapi refuses is not in the error', async () => {
		idp.tokenResponse = {
			access_token: 'LEAK-ACCESS',
			refresh_token: 'LEAK-REFRESH',
			token_type: 'mac',
			id_token: 'LEAK-ID',
		};
		const error = await rejection(
			provider().exchange({ callback: approved(), ...FLOW }),
		);
		expectNoLeak(error);
	});

	test('a nonce mismatch does not keep the claims', async () => {
		idp.claims = { nonce: 'other', email: 'leak@example.test' };
		expectNoLeak(
			await rejection(provider().exchange({ callback: approved(), ...FLOW })),
			['leak@example.test'],
		);
	});

	test('a refused code does not keep the callback', async () => {
		expectNoLeak(
			await rejection(
				provider().exchange({ callback: approved('stale-code'), ...FLOW }),
			),
			['stale-code'],
		);
	});
});

function expectNoLeak(error: unknown, secrets: string[] = []) {
	const e = error as SocialError;
	const seen = [
		JSON.stringify(e, Object.getOwnPropertyNames(e)),
		JSON.stringify(e.cause),
		inspect(e, { depth: 10 }),
		String(e.message),
	].join('\n');
	for (const secret of [
		'LEAK-',
		'good-code',
		'access-token-1',
		'secret-1',
		...secrets,
	]) {
		expect(seen).not.toContain(secret);
	}
}
