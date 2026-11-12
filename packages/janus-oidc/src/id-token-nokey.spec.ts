import { describe, expect, test } from 'bun:test';
import {
	createMemorySigningKeys,
	createOAuthEndpoints,
	createOAuthServer,
} from '@softistx/janus-oauth';
import {
	authorizationCodeFlow,
	issuer,
	rawOptions,
	serverOptions,
	tenant,
} from '../test/flow';
import { createOidcProvider } from './create';

describe('the token endpoint when the ID Token has no signing key', () => {
	test('answers 503 temporarily_unavailable, not a 500', async () => {
		const oidc = createOidcProvider(rawOptions());
		const t = await tenant();
		// Access tokens sign with a key; the ID Token hook reads an empty store.
		const server = createOAuthServer({
			...serverOptions(t, oidc),
			tokenResponse: oidc.tokenResponse({
				issuer,
				keys: createMemorySigningKeys(),
			}),
		});
		const endpoints = createOAuthEndpoints(server, { consentUrl: '/consent' });
		const user = await t.auth.create({ email: 'a@example.test', name: 'A' });
		const env = { ...t, oidc, oauth: server, endpoints, user };

		const response = await authorizationCodeFlow(env as never);
		expect(response.status).toBe(503);
		expect(await response.json()).toMatchObject({
			error: 'temporarily_unavailable',
		});
	});
});
