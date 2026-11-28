/** The `accessTokens` option: opaque (the default) or JWT with signing keys. */

import type { AccessTokenClaimsHook } from '../jwt/sign';
import { assertSigningKeyStore, type SigningKeyStore } from '../keys/store';
import type { AccessTokenScopesHook } from './access-token-scopes';

/**
 * The format of the access tokens. Opaque (a random string, looked up by its
 * hash) is the default. `{ format: 'jwt', keys }` issues RFC 9068 JWTs signed
 * with the `current` key of `keys`; run `rotateSigningKeys` first, and serve
 * the JWKS from `createOAuthEndpoints`. Refresh tokens stay opaque.
 */
export type OAuthAccessTokens =
	| {
			readonly format?: 'opaque';
			readonly keys?: undefined;
			readonly claims?: undefined;
			/** Narrows the scopes of every access token; see `AccessTokenScopesHook`. */
			readonly scopes?: AccessTokenScopesHook;
	  }
	| {
			readonly format: 'jwt';
			readonly keys: SigningKeyStore;
			/**
			 * Adds claims (a `roles` array, say) to every JWT access token, at
			 * signing time; see `AccessTokenClaimsHook`.
			 */
			readonly claims?: AccessTokenClaimsHook;
			/** Narrows the scopes of every access token, before `claims`; see `AccessTokenScopesHook`. */
			readonly scopes?: AccessTokenScopesHook;
	  };

/** The hook that adds claims to JWT access tokens, or `null`. */
export function resolveAccessTokenClaims(
	accessTokens: OAuthAccessTokens | undefined,
): AccessTokenClaimsHook | null {
	const claims: unknown = accessTokens?.claims;
	if (claims === undefined) return null;
	if (typeof claims !== 'function') {
		throw new TypeError(
			'createOAuthServer: accessTokens.claims must be a function',
		);
	}
	if (accessTokens?.format !== 'jwt') {
		throw new TypeError(
			"createOAuthServer: accessTokens.claims needs format 'jwt': an opaque token carries no claims",
		);
	}
	return claims as AccessTokenClaimsHook;
}

export function resolveSigningKeys(
	accessTokens: OAuthAccessTokens | undefined,
): SigningKeyStore | null {
	const format: unknown = accessTokens?.format ?? 'opaque';
	if (format === 'opaque') return null;
	if (format !== 'jwt' || accessTokens?.keys === undefined) {
		throw new TypeError(
			"createOAuthServer: accessTokens.format must be 'opaque' or 'jwt' (with keys)",
		);
	}
	assertSigningKeyStore(
		accessTokens.keys,
		'createOAuthServer: accessTokens.keys',
	);
	return accessTokens.keys;
}
