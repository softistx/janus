/** Signing an ID Token with the server's current signing key. */

import {
	NoSigningKeyError,
	type SigningKeyRecord,
	type SigningKeyStore,
} from '@softistx/janus-oauth';
import { importJWK, SignJWT } from 'jose';

/** The `current` key at `now`. A `NoSigningKeyError` (an `OAuthError` `temporarily_unavailable`, answered 503) when there is none: a failure to fix, never a client's mistake. */
export async function currentKey(
	keys: SigningKeyStore,
	now: Date,
): Promise<SigningKeyRecord> {
	const key = await keys.findCurrentKey(now);
	if (key === null) {
		throw new NoSigningKeyError(
			'createOidcProvider: no current signing key: run rotateSigningKeys before issuing ID Tokens or logout tokens',
		);
	}
	return key;
}

export interface IdTokenClaims {
	readonly iss: string;
	readonly sub: string;
	readonly aud: string;
	readonly iat: Date;
	readonly exp: Date;
	/** The rest: `auth_time`, `nonce`, `at_hash`, `amr`, `acr`, scope claims. */
	readonly extra: Readonly<Record<string, unknown>>;
}

/** The compact JWT, with the key's `alg` and `kid` in the header. Only the private JWK is read. */
export async function signIdToken(
	key: SigningKeyRecord,
	claims: IdTokenClaims,
): Promise<string> {
	const secret = await importJWK({ ...key.privateJwk }, key.alg);
	return new SignJWT({ ...claims.extra })
		.setProtectedHeader({ alg: key.alg, typ: 'JWT', kid: key.kid })
		.setIssuer(claims.iss)
		.setSubject(claims.sub)
		.setAudience(claims.aud)
		.setIssuedAt(claims.iat)
		.setExpirationTime(claims.exp)
		.sign(secret);
}
