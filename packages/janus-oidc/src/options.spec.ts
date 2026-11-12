import { describe, expect, test } from 'bun:test';
import {
	createMemorySigningKeys,
	createOAuthEndpoints,
	createOAuthServer,
	NoSigningKeyError,
} from '@softistx/janus-oauth';
import { rawOptions, resource, serverOptions, tenant } from '../test/flow';
import { createOidcProvider } from './create';

describe('wiring errors are a TypeError', () => {
	test('claims must be a function', () => {
		expect(() => createOidcProvider({ claims: {} as never })).toThrow(
			'createOidcProvider: claims must be a function',
		);
	});

	test('scopeClaims must list claim names', () => {
		expect(() =>
			createOidcProvider(
				rawOptions({ scopeClaims: { roles: 'roles' as never } }),
			),
		).toThrow('scopeClaims.roles must be a list of claim names');
	});

	test('idToken.lifetime must be a duration', () => {
		expect(() =>
			createOidcProvider(
				rawOptions({ idToken: { lifetime: 'soon' as never } }),
			),
		).toThrow(TypeError);
	});

	test('paths.userinfo must be a path or an https URL', () => {
		expect(() =>
			createOidcProvider(rawOptions({ paths: { userinfo: 'me' } })),
		).toThrow('paths.userinfo is not a path or an absolute URL');
		expect(() =>
			createOidcProvider(
				rawOptions({ paths: { userinfo: 'http://example.test/me' } }),
			),
		).toThrow('must be an https: URL');
		expect(() =>
			createOidcProvider(rawOptions({ paths: { userinfo: '//evil.test/me' } })),
		).toThrow('is not a path');
	});

	test('tokenResponse needs a signing key store', () => {
		const oidc = createOidcProvider(rawOptions());
		expect(() =>
			oidc.tokenResponse({
				issuer: 'https://id.example.test',
				keys: {} as never,
			}),
		).toThrow('createOidcProvider: keys: the store has no findKeys() method');
	});

	test('endpoints() refuses a server whose issuer has no hook, and one with opaque tokens', async () => {
		const oidc = createOidcProvider(rawOptions());
		const t = await tenant();
		const { tokenResponse: _drop, ...bare } = serverOptions(
			t,
			createOidcProvider(rawOptions()),
		);
		const unhooked = createOAuthServer(bare);
		const endpoints = createOAuthEndpoints(unhooked, {
			consentUrl: '/consent',
		});
		expect(() => oidc.endpoints(unhooked, endpoints, { resource })).toThrow(
			"no tokenResponse hook was made for this server's issuer",
		);

		const { accessTokens: _tokens, ...opaque } = serverOptions(t, oidc);
		const server = createOAuthServer(opaque);
		expect(() =>
			oidc.endpoints(
				server,
				createOAuthEndpoints(server, { consentUrl: '/consent' }),
				{ resource },
			),
		).toThrow('the server has no JWKS');
	});

	test('no current key at issuing time is an Error, not a client mistake', async () => {
		const oidc = createOidcProvider(rawOptions());
		const hook = oidc.tokenResponse({
			issuer: 'https://id.example.test',
			keys: createMemorySigningKeys(),
		});
		const context = {
			issuer: 'https://id.example.test',
			scopes: ['openid'],
			issuedAt: new Date(),
			user: { id: 'u' },
			client: { id: 'c' },
			tokens: { accessToken: 't', expiresIn: 60 },
			grantType: 'authorization_code',
		};
		const error = await (async () => hook(context as never))().catch(
			(e: unknown) => e,
		);
		expect(error).toBeInstanceOf(NoSigningKeyError);
		expect(error).toMatchObject({
			code: 'temporarily_unavailable',
			status: 503,
			message: expect.stringContaining('no current signing key'),
		});
	});
});
