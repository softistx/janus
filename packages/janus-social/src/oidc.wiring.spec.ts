import { describe, expect, test } from 'bun:test';
import { json } from '../test/fake-provider';
import { approved, FLOW, serveOidc } from '../test/oidc-server';
import { oidcProvider } from './oidc';
import { credentials, HOST, ISSUER, useOidcFake } from './oidc.fixtures';

const { fake, provider, reasonOf } = useOidcFake();

describe('oidcProvider wiring', () => {
	const bad = (patch: Record<string, unknown>) =>
		expect(() =>
			oidcProvider({ ...credentials, issuer: ISSUER, ...patch } as never),
		);

	test('refuses an issuer that is not https', () => {
		bad({ issuer: 'http://state.idp.example.test' }).toThrow(TypeError);
		bad({ issuer: 'idp' }).toThrow(TypeError);
	});

	test('refuses missing credentials and a redirect URI that is not https', () => {
		bad({ clientId: '' }).toThrow(TypeError);
		bad({ clientSecret: undefined }).toThrow(TypeError);
		bad({ redirectUri: 'http://app.example.test/cb' }).toThrow(TypeError);
		bad({ scopes: ['a b'] }).toThrow(TypeError);
	});

	test('refuses a timeout that is not positive', () => {
		bad({ timeout: 0 }).toThrow(TypeError);
		bad({ timeout: -1 }).toThrow(TypeError);
	});

	test('refuses a timeout that is not finite', () => {
		bad({ timeout: Number.NaN }).toThrow(TypeError);
		bad({ timeout: Number.POSITIVE_INFINITY }).toThrow(TypeError);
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
				authorization_endpoint: 'http://state.idp.example.test/authorize',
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
