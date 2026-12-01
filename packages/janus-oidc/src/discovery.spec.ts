import { describe, expect, test } from 'bun:test';
import {
	createMemorySigningKeys,
	createOAuthEndpoints,
	createOAuthServer,
} from '@softistx/janus-oauth';
import { decodeProtectedHeader } from 'jose';
import * as oauth4webapi from 'oauth4webapi';
import {
	detailsSetup,
	issuer,
	rawOptions,
	resource,
	serverOptions,
	setup,
	tenant,
	tokensOf,
} from '../test/flow';
import { createOidcProvider } from './create';

const get = (url: string) => new Request(url);

describe('discovery', () => {
	test('publishes acr_values_supported only when configured', async () => {
		const plain = await setup();
		const none = (await (
			await plain.provider.discovery(get(plain.provider.urls.discovery))
		).json()) as Record<string, unknown>;
		expect(none['acr_values_supported']).toBeUndefined();

		const env = await setup({
			acrValuesSupported: ['urn:example:pwd', 'urn:example:mfa'],
		});
		const doc = (await (
			await env.provider.discovery(get(env.provider.urls.discovery))
		).json()) as Record<string, unknown>;
		expect(doc['acr_values_supported']).toEqual([
			'urn:example:pwd',
			'urn:example:mfa',
		]);
	});

	test('advertises back-channel logout only when configured', async () => {
		const doc = async (env: Awaited<ReturnType<typeof setup>>) =>
			(await (
				await env.provider.discovery(get(env.provider.urls.discovery))
			).json()) as Record<string, unknown>;
		const off = await doc(await setup());
		expect(off['backchannel_logout_supported']).toBeUndefined();
		expect(off['backchannel_logout_session_supported']).toBeUndefined();
		const on = await doc(await setup({ backchannelLogout: {} }));
		expect(on['backchannel_logout_supported']).toBe(true);
		expect(on['backchannel_logout_session_supported']).toBe(true);
	});

	test('refuses an acrValuesSupported entry with a space', () => {
		expect(() =>
			createOidcProvider(rawOptions({ acrValuesSupported: ['a b'] })),
		).toThrow(TypeError);
	});

	test('merges the OAuth metadata with what OpenID Connect adds', async () => {
		const env = await setup();
		const response = await env.provider.discovery(
			get(env.provider.urls.discovery),
		);
		const doc = (await response.json()) as Record<string, unknown>;
		expect(env.provider.urls.discovery).toBe(
			`${issuer}/.well-known/openid-configuration`,
		);
		expect(doc).toMatchObject({
			issuer,
			authorization_endpoint: `${issuer}/authorize`,
			token_endpoint: `${issuer}/token`,
			jwks_uri: `${issuer}/jwks.json`,
			userinfo_endpoint: `${issuer}/userinfo`,
			id_token_signing_alg_values_supported: ['ES256'],
			subject_types_supported: ['public'],
			response_types_supported: ['code'],
			code_challenge_methods_supported: ['S256'],
			request_uri_parameter_supported: false,
			claims_parameter_supported: false,
		});
		expect(doc['scopes_supported']).toEqual(
			expect.arrayContaining(['openid', 'profile', 'email']),
		);
		expect(doc['claims_supported']).toEqual(
			expect.arrayContaining([
				'sub',
				'iss',
				'aud',
				'exp',
				'iat',
				'auth_time',
				'nonce',
				'at_hash',
				'amr',
				'acr',
				'sid',
				'name',
				'email',
				'phone_number',
			]),
		);
		expect(response.headers.get('cache-control')).toBe('public, max-age=300');
	});

	test('oauth4webapi accepts the document as the issuer own', async () => {
		const env = await setup();
		const response = await env.provider.discovery(
			get(env.provider.urls.discovery),
		);
		const as = await oauth4webapi.processDiscoveryResponse(
			new URL(issuer),
			response,
		);
		expect(as['userinfo_endpoint']).toBe(`${issuer}/userinfo`);
	});

	test('claims_supported lists the claims of your own scopes', async () => {
		const env = await setup({ scopeClaims: { roles: ['roles'] } });
		const doc = (await (
			await env.provider.discovery(get(env.provider.urls.discovery))
		).json()) as { claims_supported: string[] };
		expect(doc['claims_supported']).toContain('roles');
	});

	test('the algorithm follows the signing keys', async () => {
		const env = await setup({}, 'EdDSA');
		const doc = (await (
			await env.provider.discovery(get(env.provider.urls.discovery))
		).json()) as Record<string, unknown>;
		expect(doc['id_token_signing_alg_values_supported']).toEqual(['EdDSA']);
	});

	test('serves only at its own path, and only GET', async () => {
		const env = await setup();
		expect((await env.provider.discovery(get(`${issuer}/other`))).status).toBe(
			404,
		);
		const post = await env.provider.discovery(
			new Request(env.provider.urls.discovery, { method: 'POST' }),
		);
		expect(post.status).toBe(405);
	});

	test('an issuer with a path puts it after the well-known segment', async () => {
		const oidc = createOidcProvider(rawOptions());
		const t = await tenant();
		const at = `${issuer}/tenant-a`;
		const oauth = createOAuthServer(serverOptions(t, oidc, { issuer: at }));
		const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' });
		const provider = oidc.endpoints(oauth, endpoints, {
			resource: 'https://api.example.test/mcp',
		});
		expect(provider.urls.discovery).toBe(
			`${issuer}/.well-known/openid-configuration/tenant-a`,
		);
		expect(provider.urls.userinfo).toBe(`${at}/userinfo`);
		const doc = (await (
			await provider.discovery(get(provider.urls.discovery))
		).json()) as Record<string, unknown>;
		expect(doc['issuer']).toBe(at);
	});

	test('paths.userinfo moves the endpoint, and the document says so', async () => {
		const env = await setup({ paths: { userinfo: '/oidc/me' } });
		expect(env.provider.urls.userinfo).toBe(`${issuer}/oidc/me`);
		const doc = (await (
			await env.provider.discovery(get(env.provider.urls.discovery))
		).json()) as Record<string, unknown>;
		expect(doc['userinfo_endpoint']).toBe(`${issuer}/oidc/me`);
	});
});

describe('discovery and authorization details (RFC 9396)', () => {
	test('passes authorization_details_types_supported through from the OAuth metadata', async () => {
		const env = await detailsSetup();
		const doc = (await (
			await env.provider.discovery(get(env.provider.urls.discovery))
		).json()) as Record<string, unknown>;
		expect(doc['authorization_details_types_supported']).toEqual(['payment']);
	});

	test('leaves it out when no resource declares a type', async () => {
		const env = await setup();
		const doc = (await (
			await env.provider.discovery(get(env.provider.urls.discovery))
		).json()) as Record<string, unknown>;
		expect(doc).not.toHaveProperty('authorization_details_types_supported');
	});
});

describe('discovery and the ID Token', () => {
	test('the document jwks_uri serves the kid of an issued id_token', async () => {
		const env = await setup();
		const tokens = await tokensOf(env);
		const doc = (await (
			await env.provider.discovery(get(env.provider.urls.discovery))
		).json()) as Record<string, unknown>;
		expect(doc['jwks_uri']).toBe(env.endpoints.urls.jwks ?? '');
		const kid = decodeProtectedHeader(tokens['id_token'] ?? '').kid;
		const served = (
			await env.endpoints.jwks?.(get(String(doc['jwks_uri'])))
		)?.json() as Promise<{ keys: { kid: string }[] }>;
		expect((await served).keys.map((k) => k.kid)).toContain(kid ?? '');
	});
});

describe('discovery before any signing key exists', () => {
	test('announces ES256, the algorithm the first rotation generates', async () => {
		const oidc = createOidcProvider(rawOptions());
		const t = { ...(await tenant()), keys: createMemorySigningKeys() };
		const oauth = createOAuthServer(serverOptions(t, oidc));
		const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' });
		const provider = oidc.endpoints(oauth, endpoints, { resource });
		const response = await provider.discovery(get(provider.urls.discovery));
		const doc = (await response.json()) as Record<string, unknown>;
		expect(doc['id_token_signing_alg_values_supported']).toEqual(['ES256']);
	});
});
