import { describe, expect, test } from 'bun:test';
import {
	CLIENT_CREDENTIALS_GRANT,
	createOAuthEndpoints,
	createOAuthServer,
	hashOAuthSecret,
	type OAuthTokenResponseContext,
} from '@softistx/janus-oauth';
import {
	bearer,
	clientId,
	issuer,
	rawOptions,
	redirectUri,
	resource,
	scopes,
	serverOptions,
	setup,
	tenant,
} from '../test/flow';
import { createOidcProvider } from './create';

describe('the id_token hook and the client_credentials grant', () => {
	test('no id_token, openid or not: a client-only token has no end user', async () => {
		const env = await setup();
		const hook = env.oidc.tokenResponse({ issuer, keys: env.keys });
		for (const scopes of [['openid', 'profile'], ['profile']]) {
			const context = {
				grantType: CLIENT_CREDENTIALS_GRANT,
				tokens: {
					accessToken: 'access-token',
					refreshToken: null,
					expiresIn: 300,
					scope: scopes.join(' '),
				},
				client: { id: clientId },
				issuer,
				user: { id: clientId },
				subjectType: 'client',
				scopes,
				resource,
				grant: {},
				issuedAt: new Date(),
			} as unknown as OAuthTokenResponseContext;
			expect(await hook(context)).toBeUndefined();
		}
	});
});

describe('userinfo and a client_credentials token', () => {
	test('a client-only token with openid is a 401, never described as a user', async () => {
		const oidc = createOidcProvider(rawOptions());
		const t = await tenant();
		const secret = 'machine/secret+1';
		await t.store.upsertClient({
			id: 'machine-1',
			name: 'Machine',
			redirectUris: [redirectUri],
			source: 'registered',
			createdAt: new Date(),
			expiresAt: null,
			tokenEndpointAuthMethod: 'client_secret_basic',
			secretHash: hashOAuthSecret(secret),
			grantTypes: [CLIENT_CREDENTIALS_GRANT],
			allowedScopes: ['openid'],
			defaultScopes: ['openid'],
		});
		const oauth = createOAuthServer(
			serverOptions(t, oidc, {
				clientCredentials: true,
				resources: { [resource]: { scopes, clientCredentials: true } },
				defaultResource: resource,
			}),
		);
		const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' });
		const provider = oidc.endpoints(oauth, endpoints, { resource });
		const response = await endpoints.token(
			new Request('https://id.example.test/token', {
				method: 'POST',
				headers: {
					'content-type': 'application/x-www-form-urlencoded',
					authorization: `Basic ${btoa(`machine-1:${encodeURIComponent(secret)}`)}`,
				},
				body: new URLSearchParams({ grant_type: CLIENT_CREDENTIALS_GRANT }),
			}),
		);
		const tokens = (await response.json()) as Record<string, unknown>;
		expect(response.status).toBe(200);
		expect(tokens).not.toHaveProperty('id_token');
		const info = await provider.userinfo(
			bearer(String(tokens['access_token'])),
		);
		expect(info.status).toBe(401);
	});
});
