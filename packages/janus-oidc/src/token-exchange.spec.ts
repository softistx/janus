import { describe, expect, test } from 'bun:test';
import {
	type OAuthAccessTokenRecord,
	type OAuthTokenResponseContext,
	TOKEN_EXCHANGE_GRANT,
} from '@softistx/janus-oauth';
import {
	authorizationCodeFlow,
	bearer,
	clientId,
	issuer,
	resource,
	setup,
	tokensOf,
} from '../test/flow';

/** The hook's input for a grant, built by hand: the exchange grant is not reachable through the server yet. */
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
