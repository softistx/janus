import { describe, expect, test } from 'bun:test';
import * as oauth4webapi from 'oauth4webapi';
import { bearer, clientId, issuer, setup, tokensOf } from '../test/flow';

async function signedIn(
	over: Parameters<typeof setup>[0] = {},
	scope = 'openid profile email',
) {
	const env = await setup(over);
	const tokens = await tokensOf(env, { scope });
	return { env, tokens, token: tokens['access_token'] ?? '' };
}

describe('userinfo', () => {
	test('claims receives the issuer as a third argument; a two-argument callback still works', async () => {
		const seen: { id: string; scopes: readonly string[]; issuer: string }[] =
			[];
		const { token, env } = await signedIn({
			claims: (user, scopes, context) => {
				seen.push({ id: user.id, scopes, issuer: context.issuer });
				return { email: 'a@b.test' };
			},
		});
		await env.provider.userinfo(
			new Request(env.provider.urls.userinfo, {
				headers: { authorization: `Bearer ${token}` },
			}),
		);
		expect(seen).toEqual([
			{ id: env.user.id, scopes: ['email', 'openid', 'profile'], issuer },
		]);
		const legacy = await signedIn({ claims: (_user, _scopes) => ({}) });
		expect(legacy.token).not.toBe('');
	});

	test('oauth4webapi reads it: sub and the claims profile and email release', async () => {
		const { env, token } = await signedIn();
		const as: oauth4webapi.AuthorizationServer = {
			issuer,
			userinfo_endpoint: env.provider.urls.userinfo,
		};
		const response = await oauth4webapi.userInfoRequest(
			as,
			{ client_id: clientId },
			token,
			{
				[oauth4webapi.customFetch]: (_url, init) =>
					env.provider.userinfo(
						new Request(env.provider.urls.userinfo, {
							headers: init.headers,
						}),
					),
			},
		);
		const body = await oauth4webapi.processUserInfoResponse(
			as,
			{ client_id: clientId },
			env.user.id,
			response,
		);
		expect(body).toEqual({
			sub: env.user.id,
			name: 'Ada Lovelace',
			given_name: 'Ada',
			family_name: 'Lovelace',
			email: 'ada@example.test',
			email_verified: true,
		});
	});

	test('scopes filter the claims: phone and address only when granted', async () => {
		const { env, token } = await signedIn({}, 'openid phone address');
		const body = (await (
			await env.provider.userinfo(bearer(token))
		).json()) as Record<string, unknown>;
		expect(body).toEqual({
			sub: env.user.id,
			phone_number: '+15550100',
			address: { country: 'GB' },
		});
	});

	test('only the openid scope: sub alone', async () => {
		const { env, token } = await signedIn({}, 'openid');
		const body = await (await env.provider.userinfo(bearer(token))).json();
		expect(body).toEqual({ sub: env.user.id });
	});

	test('a scope of your own releases the claims scopeClaims names', async () => {
		const { env, token } = await signedIn(
			{ scopeClaims: { read: ['roles'] } },
			'openid read',
		);
		const body = await (await env.provider.userinfo(bearer(token))).json();
		expect(body).toEqual({ sub: env.user.id, roles: ['admin'] });
	});

	test('claims cannot replace sub', async () => {
		const { env, token } = await signedIn({
			claims: () => ({ sub: 'forged', email: 'a@b.test' }) as never,
		});
		const body = (await (
			await env.provider.userinfo(bearer(token))
		).json()) as Record<string, unknown>;
		expect(body['sub']).toBe(env.user.id);
	});

	test('claims is asked with the user id and the granted scopes', async () => {
		const seen: unknown[] = [];
		const { env, token } = await signedIn({
			claims: (user, scopes) => {
				seen.push([user, scopes]);
				return {};
			},
		});
		await env.provider.userinfo(bearer(token));
		expect(seen).toEqual([
			[{ id: env.user.id }, ['email', 'openid', 'profile']],
		]);
	});

	test('POST works too and the answer is never cached', async () => {
		const { env, token } = await signedIn();
		const response = await env.provider.userinfo(bearer(token, 'POST'));
		expect(response.status).toBe(200);
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(response.headers.get('content-type')).toBe('application/json');
	});
});

describe('userinfo over POST', () => {
	test('answers the same claims as GET (OpenID Connect Core §5.3.1)', async () => {
		const { env, token } = await signedIn();
		const get = await env.provider.userinfo(bearer(token));
		const post = await env.provider.userinfo(bearer(token, 'POST'));
		expect(post.status).toBe(200);
		expect(await post.json()).toEqual(await get.json());
	});
});

describe('userinfo errors (RFC 6750)', () => {
	test('no credentials: 401 with a bare challenge', async () => {
		const { env } = await signedIn();
		const response = await env.provider.userinfo(
			new Request(env.provider.urls.userinfo),
		);
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toBe(
			'Bearer realm="userinfo"',
		);
	});

	test('a token nobody issued: 401 invalid_token', async () => {
		const { env } = await signedIn();
		const response = await env.provider.userinfo(bearer('nope'));
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toBe(
			'Bearer realm="userinfo", error="invalid_token"',
		);
	});

	test('a revoked grant: 401 invalid_token', async () => {
		const { env, token } = await signedIn();
		await env.oauth.grants.revokeAll({ id: env.user.id });
		const response = await env.provider.userinfo(bearer(token));
		expect(response.status).toBe(401);
	});

	test('a token without openid: 403 insufficient_scope naming it', async () => {
		const { env, token } = await signedIn({}, 'profile read');
		const response = await env.provider.userinfo(bearer(token));
		expect(response.status).toBe(403);
		expect(response.headers.get('www-authenticate')).toBe(
			'Bearer realm="userinfo", error="insufficient_scope", scope="openid"',
		);
	});

	test('other methods: 405', async () => {
		const { env, token } = await signedIn();
		const response = await env.provider.userinfo(bearer(token, 'DELETE'));
		expect(response.status).toBe(405);
		expect(response.headers.get('allow')).toBe('GET, POST');
	});

	test('a claims failure rejects, never a 401', async () => {
		const { env, token } = await signedIn({
			claims: () => {
				throw new Error('directory is down');
			},
		});
		await expect(env.provider.userinfo(bearer(token))).rejects.toThrow(
			'directory is down',
		);
	});

	test('routes mount GET and POST on the userinfo path', async () => {
		const { env } = await signedIn();
		expect(env.provider.routes.map((r) => `${r.method} ${r.path}`)).toEqual([
			'GET /.well-known/openid-configuration',
			'GET /userinfo',
			'POST /userinfo',
		]);
	});
});
