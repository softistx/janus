import { describe, expect, test } from 'bun:test';
import {
	createOAuthEndpoints,
	createOAuthServer,
	hashOAuthSecret,
	type OAuthAccessTokenRecord,
	type OAuthTokenResponseContext,
	TOKEN_EXCHANGE_GRANT,
} from '@softistx/janus-oauth';
import {
	authorizationCodeFlow,
	bearer,
	clientId,
	issuer,
	rawOptions,
	redirectUri,
	resource,
	serverOptions,
	setup,
	tenant,
	tokensOf,
} from '../test/flow';
import { createOidcProvider } from './create';

/** The hook's input for a grant, built by hand. */
function contextOf(
	env: Awaited<ReturnType<typeof setup>>,
	grantType: OAuthTokenResponseContext['grantType'],
	scopes: readonly string[],
): OAuthTokenResponseContext {
	return {
		grantType,
		tokens: {
			accessToken: 'access-token',
			refreshToken: null,
			expiresIn: 300,
			scope: scopes.join(' '),
		},
		client: { id: clientId },
		issuer,
		user: { id: env.user.id },
		scopes,
		resource,
		grant: {},
		issuedAt: new Date(),
	} as unknown as OAuthTokenResponseContext;
}

describe('the id_token hook and the token exchange grant', () => {
	test('no id_token on the exchange grant, openid or not', async () => {
		const env = await setup();
		const hook = env.oidc.tokenResponse({ issuer, keys: env.keys });
		for (const scopes of [['openid', 'profile'], ['profile']]) {
			expect(
				await hook(contextOf(env, TOKEN_EXCHANGE_GRANT, scopes)),
			).toBeUndefined();
		}
	});

	test('still an id_token on authorization_code with openid', async () => {
		const env = await setup();
		const hook = env.oidc.tokenResponse({ issuer, keys: env.keys });
		const extra = await hook(
			contextOf(env, 'authorization_code', ['openid', 'profile']),
		);
		expect(typeof extra?.['id_token']).toBe('string');
		const response = await authorizationCodeFlow(env);
		expect((await response.json()) as Record<string, unknown>).toHaveProperty(
			'id_token',
		);
	});
});

describe('userinfo of an exchanged token', () => {
	test('reports the subject and leaks no act claim', async () => {
		const env = await setup();
		const tokens = await tokensOf(env);
		const find = env.store.findAccessToken.bind(env.store);
		env.store.findAccessToken = async (hash) => {
			const record = await find(hash);
			return record === null
				? null
				: ({
						...record,
						actor: { sub: 'actor-client', clientId: 'actor-client' },
					} satisfies OAuthAccessTokenRecord);
		};
		const response = await env.provider.userinfo(
			bearer(tokens['access_token'] ?? ''),
		);
		expect(response.status).toBe(200);
		const body = (await response.json()) as Record<string, unknown>;
		expect(body['sub']).toBe(env.user.id);
		expect(body).not.toHaveProperty('act');
		expect(JSON.stringify(body)).not.toContain('actor-client');
	});
});

describe('a real token exchange, end to end', () => {
	test('no id_token in the answer, and userinfo reports the user with no act', async () => {
		const oidc = createOidcProvider(rawOptions());
		const t = await tenant();
		const exchanger = { id: 'exchanger-1', secret: 'exchanger/secret+1' };
		await t.store.upsertClient({
			id: exchanger.id,
			name: 'Exchanging client',
			redirectUris: [redirectUri],
			source: 'registered',
			createdAt: new Date(),
			expiresAt: null,
			tokenEndpointAuthMethod: 'client_secret_basic',
			secretHash: hashOAuthSecret(exchanger.secret),
			grantTypes: [TOKEN_EXCHANGE_GRANT],
		});
		const oauth = createOAuthServer(
			serverOptions(t, oidc, {
				tokenExchange: { policy: () => ({ mode: 'delegation' }) },
			}),
		);
		const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' });
		const provider = oidc.endpoints(oauth, endpoints, { resource });
		const user = await t.auth.create({
			email: 'ada@example.test',
			name: 'Ada Lovelace',
		});
		const env = { oauth, endpoints, user };

		const tokens = await tokensOf(env, { scope: 'openid profile' });
		expect(tokens).toHaveProperty('id_token');

		const response = await endpoints.token(
			new Request('https://id.example.test/token', {
				method: 'POST',
				headers: {
					'content-type': 'application/x-www-form-urlencoded',
					authorization: `Basic ${btoa(`${exchanger.id}:${encodeURIComponent(exchanger.secret)}`)}`,
				},
				body: new URLSearchParams({
					grant_type: TOKEN_EXCHANGE_GRANT,
					subject_token: tokens['access_token'] ?? '',
					subject_token_type: 'urn:ietf:params:oauth:token-type:access_token',
				}),
			}),
		);
		expect(response.status).toBe(200);
		const exchanged = (await response.json()) as Record<string, unknown>;
		expect(exchanged).not.toHaveProperty('id_token');
		expect(exchanged['access_token']).toBeString();

		const info = await provider.userinfo(
			bearer(String(exchanged['access_token'])),
		);
		expect(info.status).toBe(200);
		const body = (await info.json()) as Record<string, unknown>;
		expect(body['sub']).toBe(user.id);
		expect(body).not.toHaveProperty('act');
	});
});
