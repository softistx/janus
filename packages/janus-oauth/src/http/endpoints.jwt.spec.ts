import { describe, expect, it } from 'bun:test';
import { decodeJwt } from 'jose';
import {
	basic,
	bearer,
	clientId,
	confidentialId,
	issuer,
	resource,
} from '../../test/flow';
import { issueJwt, jwtSetup } from '../jwt/jwt.fixtures';
import { createOAuthEndpoints } from './endpoints';
import { approvedCode, codeBody, form, get, wire } from './endpoints.fixtures';

async function wireJwt(allow: boolean | { resources: string[] } = true) {
	const env = await jwtSetup();
	const calls: string[] = [];
	const endpoints = createOAuthEndpoints(env.oauth, {
		consentUrl: '/consent',
		introspection: {
			authorize: (request, client) => {
				calls.push(`${client.id} ${request.headers.get('x-caller') ?? ''}`);
				return allow;
			},
		},
	});
	return { ...env, endpoints, calls };
}

const introspectRequest = (token: string, headers = {}) =>
	new Request(`${issuer}/introspect`, {
		method: 'POST',
		headers: {
			'content-type': 'application/x-www-form-urlencoded',
			authorization: basic(),
			...headers,
		},
		body: new URLSearchParams({ token }),
	});

describe('jwks endpoint', () => {
	it('serves the public keys, cacheable, with no private member', async () => {
		const env = await wireJwt();
		const response = await env.endpoints.jwks?.(get('/jwks.json'));
		expect(response?.status).toBe(200);
		expect(response?.headers.get('cache-control')).toBe('public, max-age=300');
		expect(response?.headers.get('access-control-allow-origin')).toBe('*');
		const body = (await response?.json()) as {
			keys: Record<string, unknown>[];
		};
		expect(body.keys).toHaveLength(1);
		expect(body.keys[0]).toMatchObject({ alg: 'ES256', use: 'sig', kty: 'EC' });
		expect('d' in (body.keys[0] ?? {})).toBe(false);
		expect(env.endpoints.routes).toContainEqual(
			expect.objectContaining({ method: 'GET', path: '/jwks.json' }),
		);
	});

	it('answers 405 to a POST, and is absent for opaque tokens', async () => {
		const env = await wireJwt();
		const response = await env.endpoints.jwks?.(
			new Request(`${issuer}/jwks.json`, { method: 'POST' }),
		);
		expect(response?.status).toBe(405);
		const opaque = wire();
		expect(opaque.endpoints.jwks).toBeUndefined();
		expect(opaque.endpoints.urls.jwks).toBeUndefined();
	});
});

describe('introspection endpoint (RFC 7662)', () => {
	it('is off unless configured', async () => {
		const { endpoints } = wire();
		expect(endpoints.introspect).toBeUndefined();
		expect(endpoints.routes.map((r) => r.path)).not.toContain('/introspect');
	});

	it('answers the claims of a live JWT, for an authorized caller', async () => {
		const env = await wireJwt();
		const { tokens } = await issueJwt(env);
		const response = await env.endpoints.introspect?.(
			introspectRequest(tokens.access_token, { 'x-caller': 'rs' }),
		);
		expect(response?.status).toBe(200);
		expect(response?.headers.get('cache-control')).toBe('no-store');
		const claims = decodeJwt(tokens.access_token);
		expect(await response?.json()).toEqual({
			active: true,
			scope: 'read',
			client_id: clientId,
			token_type: 'Bearer',
			exp: claims.exp,
			iat: claims.iat,
			sub: env.user.id,
			aud: resource,
			iss: issuer,
			jti: claims.jti,
		});
		expect(env.calls).toEqual([`${confidentialId} rs`]);
	});

	it('answers active:false for a revoked JWT', async () => {
		const env = await wireJwt();
		const { tokens } = await issueJwt(env);
		await env.oauth.revoke({
			token: tokens.access_token,
			client_id: clientId,
		});
		const response = await env.endpoints.introspect?.(
			introspectRequest(tokens.access_token),
		);
		expect(await response?.json()).toEqual({ active: false });
	});

	it('answers active:false for an unknown, malformed or expired token, and a refresh token', async () => {
		const env = await wireJwt();
		const { tokens } = await issueJwt(env);
		for (const token of ['nope', 'a.b.c', tokens.refresh_token]) {
			const response = await env.endpoints.introspect?.(
				introspectRequest(token),
			);
			expect(await response?.json()).toEqual({ active: false });
		}
		env.clock.advance(3600_000);
		const expired = await env.endpoints.introspect?.(
			introspectRequest(tokens.access_token),
		);
		expect(await expired?.json()).toEqual({ active: false });
	});

	it('refuses an unauthorized caller with 401 and introspects nothing', async () => {
		const env = await wireJwt(false);
		const { tokens } = await issueJwt(env);
		const response = await env.endpoints.introspect?.(
			introspectRequest(tokens.access_token),
		);
		expect(response?.status).toBe(401);
		expect(await response?.json()).toMatchObject({ error: 'invalid_client' });
	});

	it('refuses an authorize result that is neither true nor { resources }', async () => {
		const env = await jwtSetup();
		const { tokens } = await issueJwt(env);
		const endpoints = createOAuthEndpoints(env.oauth, {
			consentUrl: '/consent',
			introspection: { authorize: () => ({}) as never },
		});
		const response = await endpoints.introspect?.(
			introspectRequest(tokens.access_token),
		);
		expect(response?.status).toBe(401);
	});

	it('needs a token, and a POST', async () => {
		const env = await wireJwt();
		const missing = await env.endpoints.introspect?.(
			form({}, { authorization: basic() }),
		);
		expect(missing?.status).toBe(400);
		const wrong = await env.endpoints.introspect?.(get('/introspect'));
		expect(wrong?.status).toBe(405);
	});

	it('introspects an opaque token too', async () => {
		const env = wire();
		const code = await approvedCode(env);
		const tokens = await env.oauth.exchange(codeBody(code));
		const endpoints = createOAuthEndpoints(env.oauth, {
			consentUrl: '/c',
			introspection: { authorize: () => true },
		});
		const response = await endpoints.introspect?.(
			introspectRequest(tokens.access_token),
		);
		const body = (await response?.json()) as Record<string, unknown>;
		expect(body['active']).toBe(true);
		expect('jti' in body).toBe(false);
	});
});

describe('introspection per audience (RFC 7662 §4)', () => {
	it('answers claims for a token of a listed resource', async () => {
		const env = await wireJwt({ resources: [resource] });
		const { tokens } = await issueJwt(env);
		const body = (await (
			await env.endpoints.introspect?.(introspectRequest(tokens.access_token))
		)?.json()) as Record<string, unknown>;
		expect(body['active']).toBe(true);
	});

	it('answers active:false for a live token of an unlisted resource', async () => {
		const env = await wireJwt({
			resources: ['https://api.example.test/other'],
		});
		const { tokens } = await issueJwt(env);
		const response = await env.endpoints.introspect?.(
			introspectRequest(tokens.access_token),
		);
		expect(await response?.json()).toEqual({ active: false });
		expect(
			await env.oauth.authenticate(bearer(tokens.access_token), { resource }),
		).not.toBeNull();
	});

	it('true admits every resource', async () => {
		const env = await wireJwt(true);
		const { tokens } = await issueJwt(env);
		const body = (await (
			await env.endpoints.introspect?.(introspectRequest(tokens.access_token))
		)?.json()) as Record<string, unknown>;
		expect(body['active']).toBe(true);
	});
});

describe('metadata with JWT access tokens', () => {
	it('adds jwks_uri and introspection_endpoint, only when on', async () => {
		const env = await wireJwt();
		const body = (await (
			await env.endpoints.metadata(
				get('/.well-known/oauth-authorization-server'),
			)
		).json()) as Record<string, unknown>;
		expect(body['jwks_uri']).toBe(`${issuer}/jwks.json`);
		expect(body['introspection_endpoint']).toBe(`${issuer}/introspect`);

		const plain = createOAuthEndpoints(env.oauth, { consentUrl: '/c' });
		const bare = (await (
			await plain.metadata(get('/.well-known/oauth-authorization-server'))
		).json()) as Record<string, unknown>;
		expect(bare['jwks_uri']).toBe(`${issuer}/jwks.json`);
		expect('introspection_endpoint' in bare).toBe(false);
	});

	it('honours custom paths', async () => {
		const env = await jwtSetup();
		const endpoints = createOAuthEndpoints(env.oauth, {
			consentUrl: '/c',
			endpoints: { jwks: '/keys', introspect: '/oauth/introspect' },
			introspection: { authorize: () => true },
		});
		expect(endpoints.urls.jwks).toBe(`${issuer}/keys`);
		expect(endpoints.urls.introspect).toBe(`${issuer}/oauth/introspect`);
	});
});
