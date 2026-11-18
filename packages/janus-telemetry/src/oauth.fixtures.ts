/** The OAuth specs' shared setup. Specs only: no case lives here. */

import {
	createMemoryStores,
	fixedClock,
	janus,
	scryptHasher,
} from '@softistx/janus';
import {
	createMemoryOAuthStore,
	createOAuthServer,
	hashOAuthSecret,
	type OAuthServerOptions,
} from '@softistx/janus-oauth';
import { z } from 'zod';

export const issuer = 'https://id.example.test';
export const resource = 'https://api.example.test/mcp';
export const redirectUri = 'https://client.example.test/callback';
export const clientId = 'client-1';
export const confidentialId = 'confidential-1';
export const confidentialSecret = 's3cret/with+odd:chars';
/** A valid S256 challenge (RFC 7636 appendix B). */
export const challenge = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';

export async function setup(overrides: Partial<OAuthServerOptions> = {}) {
	const clock = fixedClock(Date.UTC(2026, 10, 3));
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
	});
	const store = createMemoryOAuthStore();
	const oauth = createOAuthServer({
		auth,
		store,
		issuer,
		resources: { [resource]: { scopes: ['read', 'write'] } },
		clock,
		...overrides,
	});
	await Promise.all([
		store.upsertClient({
			id: clientId,
			name: 'Example client',
			redirectUris: [redirectUri],
			source: 'registered',
			createdAt: clock.now(),
			expiresAt: null,
		}),
		store.upsertClient({
			id: confidentialId,
			name: 'Confidential client',
			redirectUris: [redirectUri],
			source: 'registered',
			createdAt: clock.now(),
			expiresAt: null,
			tokenEndpointAuthMethod: 'client_secret_basic',
			secretHash: hashOAuthSecret(confidentialSecret),
		}),
	]);
	return { auth, store, oauth, clock };
}

/** An `/authorize` query that is valid; override a parameter. */
export const query = (
	overrides: Readonly<Record<string, string | undefined>> = {},
): Record<string, string | undefined> => ({
	response_type: 'code',
	client_id: clientId,
	redirect_uri: redirectUri,
	resource,
	scope: 'read',
	state: 'xyz',
	code_challenge: challenge,
	code_challenge_method: 'S256',
	...overrides,
});
