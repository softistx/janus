/** The `accessTokens` option: opaque (the default) or JWT with signing keys. */

import { assertSigningKeyStore, type SigningKeyStore } from '../keys/store';

/**
 * The format of the access tokens. Opaque (a random string, looked up by its
 * hash) is the default. `{ format: 'jwt', keys }` issues RFC 9068 JWTs signed
 * with the `current` key of `keys`; run `rotateSigningKeys` first, and serve
 * the JWKS from `createOAuthEndpoints`. Refresh tokens stay opaque.
 */
export type OAuthAccessTokens =
	| { readonly format?: 'opaque'; readonly keys?: undefined }
	| { readonly format: 'jwt'; readonly keys: SigningKeyStore };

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
