import { describe, expect, test } from 'bun:test';
import { decodeProtectedHeader, jwtVerify } from 'jose';
import * as oauth4webapi from 'oauth4webapi';
import {
	authorizationCodeFlow,
	bearer,
	clientId,
	codeOf,
	issuer,
	localJwks,
	query,
	setup,
	tokenRequest,
	tokensOf,
} from '../test/flow';

const client: oauth4webapi.Client = { client_id: clientId };

async function authorizationServer(env: Awaited<ReturnType<typeof setup>>) {
	const response = await env.provider.discovery(
		new Request(env.provider.urls.discovery),
	);
	return oauth4webapi.processDiscoveryResponse(new URL(issuer), response);
}

/** The left half of the hash, computed here and not by the code under test. */
async function expectedAtHash(token: string, algorithm: 'SHA-256' | 'SHA-512') {
	const digest = new Uint8Array(
		await crypto.subtle.digest(algorithm, new TextEncoder().encode(token)),
	);
	return Buffer.from(digest.slice(0, digest.length / 2)).toString('base64url');
}

describe('the ID Token of an authorization code flow', () => {
	test('carries the amr and auth_time of a sign-in proven elsewhere, from signInProven', async () => {
		const env = await setup();
		const provedAt = new Date(Date.now() - 300_000);
		const signedIn = await env.auth.signInProven(env.user, {
			amr: ['pwd', 'otp', 'mfa'],
			authenticatedAt: provedAt,
		});
		if (signedIn.status !== 'signedIn') throw new Error('expected a session');
		const current = await env.auth.authenticate(bearer(signedIn.token));
		if (current === null) throw new Error('no session');
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo } = await env.oauth.approve(current, requestId, {
			amr: current.session.amr,
		});
		const response = await tokenRequest(env.endpoints, codeOf(redirectTo));
		const tokens = (await response.json()) as Record<string, string>;
		const jwks = await localJwks(env.oauth);
		const { payload } = await jwtVerify(tokens['id_token'] ?? '', jwks);

		expect(payload['amr']).toEqual(['pwd', 'otp', 'mfa']);
		expect(payload['auth_time']).toBe(Math.floor(provedAt.getTime() / 1000));
	});

	test('oauth4webapi validates it: issuer, audience, expiry, nonce, auth_time', async () => {
		const env = await setup();
		const as = await authorizationServer(env);
		const authTime = new Date(Date.now() - 120_000);
		const response = await authorizationCodeFlow(
			env,
			{},
			{ authTime, amr: ['pwd', 'otp'], acr: 'urn:example:mfa' },
		);
		const result = await oauth4webapi.processAuthorizationCodeResponse(
			as,
			client,
			response,
			{ expectedNonce: 'n-0S6_WzA2Mj', requireIdToken: true, maxAge: 3600 },
		);
		const claims = oauth4webapi.getValidatedIdTokenClaims(result);
		expect(claims).toMatchObject({
			iss: issuer,
			aud: clientId,
			sub: env.user.id,
			nonce: 'n-0S6_WzA2Mj',
			auth_time: Math.floor(authTime.getTime() / 1000),
			amr: ['pwd', 'otp'],
			acr: 'urn:example:mfa',
		});
		expect(claims?.exp).toBeGreaterThan(claims?.iat ?? Infinity);
	});

	test('carries the approval sid', async () => {
		const env = await setup();
		const tokens = await tokensOf(env, {}, { sid: 'ses_42' });
		const jwks = await localJwks(env.oauth);
		const { payload } = await jwtVerify(tokens['id_token'] ?? '', jwks);
		expect(payload['sid']).toBe('ses_42');
	});

	test('signs with findCurrentKey alone: a findKeys that throws does not stop an ID Token', async () => {
		const env = await setup();
		env.keys.findKeys = async () => {
			throw new Error('findKeys must not be called to sign');
		};
		const tokens = await tokensOf(env);
		expect(tokens['id_token']?.split('.')).toHaveLength(3);
	});

	test('its signature verifies against the published JWKS, with the key id and algorithm', async () => {
		const env = await setup();
		const tokens = await tokensOf(env);
		const idToken = tokens['id_token'] ?? '';
		const jwks = await localJwks(env.oauth);
		const { payload, protectedHeader } = await jwtVerify(idToken, jwks, {
			issuer,
			audience: clientId,
		});
		const [current] = await env.keys.findKeys(new Date());
		expect(protectedHeader).toMatchObject({ alg: 'ES256', kid: current?.kid });
		expect(decodeProtectedHeader(idToken).typ).toBe('JWT');
		expect(payload['at_hash']).toBe(
			await expectedAtHash(tokens['access_token'] ?? '', 'SHA-256'),
		);
	});

	test('at_hash follows the algorithm: SHA-512 for Ed25519', async () => {
		const env = await setup({}, 'EdDSA');
		const tokens = await tokensOf(env);
		const jwks = await localJwks(env.oauth);
		const { payload, protectedHeader } = await jwtVerify(
			tokens['id_token'] ?? '',
			jwks,
		);
		expect(protectedHeader.alg).toBe('EdDSA');
		expect(payload['at_hash']).toBe(
			await expectedAtHash(tokens['access_token'] ?? '', 'SHA-512'),
		);
	});

	test('without a nonce, auth_time, amr or acr, the token states none', async () => {
		const env = await setup();
		const tokens = await tokensOf(env, { nonce: undefined });
		const jwks = await localJwks(env.oauth);
		const { payload } = await jwtVerify(tokens['id_token'] ?? '', jwks);
		for (const claim of ['nonce', 'auth_time', 'amr', 'acr', 'sid']) {
			expect(payload).not.toHaveProperty(claim);
		}
	});

	test('the access token keeps its own standard fields beside id_token', async () => {
		const env = await setup();
		const tokens = await tokensOf(env);
		expect(tokens).toMatchObject({
			token_type: 'Bearer',
			scope: 'email openid profile',
		});
		expect(Object.keys(tokens)).toContain('id_token');
		expect(Object.keys(tokens)).toContain('refresh_token');
	});

	test('no id_token without the openid scope', async () => {
		const env = await setup();
		const tokens = await tokensOf(env, {
			scope: 'profile read',
			nonce: undefined,
		});
		expect(tokens).not.toHaveProperty('id_token');
	});

	test('a refresh answers a new ID Token with the original auth_time and no nonce', async () => {
		const env = await setup();
		const authTime = new Date(Date.now() - 600_000);
		const first = await tokensOf(env, {}, { authTime, sid: 'ses_1' });
		const response = await env.endpoints.token(
			new Request('https://id.example.test/token', {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: new URLSearchParams({
					grant_type: 'refresh_token',
					refresh_token: first['refresh_token'] ?? '',
					client_id: clientId,
				}),
			}),
		);
		const refreshed = (await response.json()) as Record<string, string>;
		const jwks = await localJwks(env.oauth);
		const { payload } = await jwtVerify(refreshed['id_token'] ?? '', jwks, {
			audience: clientId,
		});
		expect(payload['auth_time']).toBe(Math.floor(authTime.getTime() / 1000));
		expect(payload['sid']).toBe('ses_1');
		expect(payload).not.toHaveProperty('nonce');
		expect(payload['at_hash']).toBe(
			await expectedAtHash(refreshed['access_token'] ?? '', 'SHA-256'),
		);
	});
});
