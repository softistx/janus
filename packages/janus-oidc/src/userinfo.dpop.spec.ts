import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import {
	createMemoryDPoPReplayCache,
	createOAuthEndpoints,
	createOAuthServer,
} from '@softistx/janus-oauth';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import {
	ada,
	clientId,
	codeOf,
	issuer,
	query,
	rawOptions,
	redirectUri,
	resource,
	serverOptions,
	tenant,
	verifier,
} from '../test/flow';
import { createOidcProvider } from './create';

const tokenUrl = `${issuer}/token`;
const userinfoUrl = `${issuer}/userinfo`;

async function dpopSetup(required = false) {
	const oidc = createOidcProvider(rawOptions());
	const t = await tenant();
	const oauth = createOAuthServer(
		serverOptions(t, oidc, {
			dpop: { replay: createMemoryDPoPReplayCache(), required },
		}),
	);
	const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' });
	const provider = oidc.endpoints(oauth, endpoints, { resource });
	const user = await t.auth.create(ada);
	const { privateKey, publicKey } = await generateKeyPair('ES256');
	const jwk = await exportJWK(publicKey);
	const sign = (htu: string, htm: string, token?: string) =>
		new SignJWT({
			htm,
			htu,
			jti: crypto.randomUUID(),
			iat: Math.floor(Date.now() / 1000),
			...(token === undefined
				? {}
				: { ath: createHash('sha256').update(token).digest('base64url') }),
		})
			.setProtectedHeader({ alg: 'ES256', typ: 'dpop+jwt', jwk })
			.sign(privateKey);
	return { oauth, endpoints, provider, user, sign };
}

async function tokensFor(
	env: Awaited<ReturnType<typeof dpopSetup>>,
	bind: boolean,
	scope = 'openid profile email',
) {
	const { requestId } = await env.oauth.authorize(query({ scope }));
	const { redirectTo } = await env.oauth.approve(env.user, requestId);
	const headers = new Headers({
		'content-type': 'application/x-www-form-urlencoded',
	});
	if (bind) headers.set('dpop', await env.sign(tokenUrl, 'POST'));
	const response = await env.endpoints.token(
		new Request(tokenUrl, {
			method: 'POST',
			headers,
			body: new URLSearchParams({
				grant_type: 'authorization_code',
				code: codeOf(redirectTo),
				redirect_uri: redirectUri,
				client_id: clientId,
				code_verifier: verifier,
			}),
		}),
	);
	expect(response.status).toBe(200);
	return (await response.json()) as Record<string, string>;
}

const call = (
	env: Awaited<ReturnType<typeof dpopSetup>>,
	scheme: string,
	token: string,
	proof?: string,
	method = 'GET',
) =>
	env.provider.userinfo(
		new Request(userinfoUrl, {
			method,
			headers: {
				authorization: `${scheme} ${token}`,
				...(proof === undefined ? {} : { dpop: proof }),
			},
		}),
	);

describe('userinfo with DPoP', () => {
	test('answers the claims for a bound token with its proof', async () => {
		const env = await dpopSetup();
		const tokens = await tokensFor(env, true);
		expect(tokens['token_type']).toBe('DPoP');
		const token = tokens['access_token'] ?? '';
		const response = await call(
			env,
			'DPoP',
			token,
			await env.sign(userinfoUrl, 'GET', token),
		);
		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({ sub: env.user.id });
	});

	test('challenges a bound token sent as a bearer with the DPoP scheme and its algorithms', async () => {
		const env = await dpopSetup();
		const token = (await tokensFor(env, true))['access_token'] ?? '';
		const response = await call(env, 'Bearer', token);
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toBe(
			'DPoP realm="userinfo", error="invalid_token", algs="ES256 EdDSA"',
		);
	});

	test('challenges a missing proof with invalid_dpop_proof', async () => {
		const env = await dpopSetup();
		const token = (await tokensFor(env, true))['access_token'] ?? '';
		const response = await call(env, 'DPoP', token);
		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({
			error: 'invalid_dpop_proof',
			error_description: 'the request has no DPoP proof',
		});
		expect(response.headers.get('www-authenticate')).toContain(
			'error="invalid_dpop_proof", error_description="the request has no DPoP proof"',
		);
	});

	test('keeps the Bearer challenge for an unknown bearer token', async () => {
		const env = await dpopSetup();
		const response = await call(env, 'Bearer', 'nope');
		expect(response.headers.get('www-authenticate')).toBe(
			'Bearer realm="userinfo", error="invalid_token"',
		);
	});

	test('still takes an unbound bearer token on a DPoP server', async () => {
		const env = await dpopSetup();
		const token = (await tokensFor(env, false))['access_token'] ?? '';
		expect((await call(env, 'Bearer', token)).status).toBe(200);
	});

	test('accepts a lowercase scheme and a POST with its htm', async () => {
		const env = await dpopSetup();
		const token = (await tokensFor(env, true))['access_token'] ?? '';
		const lower = await call(
			env,
			'dpop',
			token,
			await env.sign(userinfoUrl, 'GET', token),
		);
		expect(lower.status).toBe(200);
		const post = await call(
			env,
			'DPoP',
			token,
			await env.sign(userinfoUrl, 'POST', token),
			'POST',
		);
		expect(post.status).toBe(200);
	});

	test('answers 403 insufficient_scope with the DPoP scheme for a bound token', async () => {
		const env = await dpopSetup();
		const token = (await tokensFor(env, true, 'read'))['access_token'] ?? '';
		const response = await call(
			env,
			'DPoP',
			token,
			await env.sign(userinfoUrl, 'GET', token),
		);
		expect(response.status).toBe(403);
		expect(response.headers.get('www-authenticate')).toBe(
			'DPoP realm="userinfo", error="insufficient_scope", algs="ES256 EdDSA", scope="openid"',
		);
	});
});
