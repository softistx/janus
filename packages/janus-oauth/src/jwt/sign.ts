/** Signing a JWT access token (RFC 9068) with the store's current key. */

import { importJWK, SignJWT } from 'jose';
import type { SigningKeyStore } from '../keys/store';
import type { SigningKeyRecord } from '../keys/types';
import { NoSigningKeyError } from '../server/errors';

/** The `typ` header of an access token JWT (RFC 9068 §2.1). */
export const ACCESS_TOKEN_TYP = 'at+jwt';

export interface AccessTokenClaims {
	readonly issuer: string;
	readonly subject: string;
	/** The resource: the `aud` claim. */
	readonly audience: string;
	readonly clientId: string;
	readonly scopes: readonly string[];
	readonly jti: string;
	readonly issuedAt: Date;
	readonly expiresAt: Date;
}

/**
 * The `current` signing key at `now`. Throws a `NoSigningKeyError` (an
 * `OAuthError` `temporarily_unavailable`, answered 503) when the store holds
 * none: a failure to fix, never a client's mistake.
 */
export async function currentSigningKey(
	keys: SigningKeyStore,
	now: Date,
): Promise<SigningKeyRecord> {
	const key = await keys.findCurrentKey(now);
	if (key === null) {
		throw new NoSigningKeyError(
			'createOAuthServer: no current signing key: run rotateSigningKeys before issuing JWT access tokens',
		);
	}
	return key;
}

/**
 * The compact JWT, signed with `key`. Only its private JWK is read; no key
 * record reaches an error.
 */
export async function signAccessToken(
	key: SigningKeyRecord,
	claims: AccessTokenClaims,
): Promise<string> {
	const secret = await importJWK({ ...key.privateJwk }, key.alg);
	return new SignJWT({
		client_id: claims.clientId,
		scope: claims.scopes.join(' '),
	})
		.setProtectedHeader({ alg: key.alg, typ: ACCESS_TOKEN_TYP, kid: key.kid })
		.setIssuer(claims.issuer)
		.setSubject(claims.subject)
		.setAudience(claims.audience)
		.setJti(claims.jti)
		.setIssuedAt(claims.issuedAt)
		.setExpirationTime(claims.expiresAt)
		.sign(secret);
}
