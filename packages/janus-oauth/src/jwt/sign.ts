/** Signing a JWT access token (RFC 9068) with the store's current key. */

import { importJWK, SignJWT } from 'jose';
import type { SigningKeyStore } from '../keys/store';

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
 * The compact JWT, signed with the `current` key at `claims.issuedAt`. Only the
 * private JWK of that key is read; no key record reaches an error. Throws a
 * plain `Error` when the store holds no current key (a failure to fix, never a
 * client's mistake).
 */
export async function signAccessToken(
	keys: SigningKeyStore,
	claims: AccessTokenClaims,
): Promise<string> {
	const key = (await keys.findKeys(claims.issuedAt)).find(
		(k) => k.status === 'current',
	);
	if (key === undefined) {
		throw new Error(
			'createOAuthServer: no current signing key: run rotateSigningKeys before issuing JWT access tokens',
		);
	}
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
