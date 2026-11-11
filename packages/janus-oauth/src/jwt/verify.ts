/** Checking the signature of a JWT access token against the published keys. */

import { decodeProtectedHeader, errors, importJWK, jwtVerify } from 'jose';
import type { SigningKeyStore } from '../keys/store';
import { ACCESS_TOKEN_TYP } from './sign';

/** What a verified token states. */
export interface VerifiedAccessToken {
	readonly jti: string;
}

/** Three dot-separated parts: the shape of a compact JWT. An opaque token has none. */
export function looksLikeJwt(token: string): boolean {
	return token.split('.').length === 3;
}

/**
 * The claims of `token` when it is a JWT access token this server signed: its
 * `kid` names a `current` or `retired` key still published at `now`, the
 * signature, `typ`, `iss` and `exp` hold. `null` otherwise; a store outage
 * rejects. It does not look at revocation: the caller checks the store.
 */
export async function verifyAccessToken(
	keys: SigningKeyStore,
	issuer: string,
	token: string,
	now: Date,
): Promise<VerifiedAccessToken | null> {
	let kid: string | undefined;
	try {
		kid = decodeProtectedHeader(token).kid;
	} catch {
		return null;
	}
	if (kid === undefined) return null;
	const key = (await keys.findPublicKeys(now)).find(
		(k) => k.kid === kid && k.status !== 'next',
	);
	if (key === undefined) return null;
	if (key.alg !== 'ES256' && key.alg !== 'EdDSA') {
		throw new TypeError('signing key store: a key has an unsupported alg');
	}
	// A corrupt record throws here: it is a fault to fix, not a token to refuse.
	const publicKey = await importJWK({ ...key.publicJwk }, key.alg);
	try {
		const { payload } = await jwtVerify(token, publicKey, {
			issuer,
			algorithms: [key.alg],
			typ: ACCESS_TOKEN_TYP,
			currentDate: now,
			requiredClaims: ['sub', 'aud', 'client_id', 'jti', 'exp', 'iat'],
		});
		return typeof payload.jti === 'string' ? { jti: payload.jti } : null;
	} catch (error) {
		if (error instanceof errors.JOSEError) return null;
		throw error;
	}
}
