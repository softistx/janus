/**
 * What the JWT access-token options refuse. Each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `bun check`, never run.
 */

import { createOAuthServer } from '../../../src/index';
import { auth, issuer, keys, resources, store } from '../setup';

// JWT access tokens: the format needs the keys that sign them, and is one of two.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	accessTokens: { format: 'jwt', keys },
});
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	accessTokens: { format: 'opaque' },
});
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error format 'jwt' needs the keys that sign the tokens
	accessTokens: { format: 'jwt' },
});
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error 'paseto' is not an access token format
	accessTokens: { format: 'paseto', keys },
});
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error opaque tokens take no keys
	accessTokens: { format: 'opaque', keys },
});

// The claims hook: data in, extra claims out; only with the JWT format.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	accessTokens: {
		format: 'jwt',
		keys,
		claims: ({ subject, scopes }) => ({ roles: [subject, ...scopes] }),
	},
});
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error claims need format 'jwt': an opaque token carries none
	accessTokens: { format: 'opaque', claims: () => ({}) },
});
