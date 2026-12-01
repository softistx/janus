/** The logout token (OpenID Connect Back-Channel Logout 1.0 §2.4): a JWT of type `logout+jwt` signed with the issuer's current key. */

import type { SigningKeyRecord } from '@softistx/janus-oauth';
import { importJWK, SignJWT } from 'jose';

/** The event member every logout token carries (§2.4). */
export const BACKCHANNEL_LOGOUT_EVENT =
	'http://schemas.openid.net/event/backchannel-logout';

export interface LogoutTokenClaims {
	readonly issuer: string;
	readonly clientId: string;
	readonly subject: string;
	readonly sid?: string;
	readonly issuedAt: Date;
	readonly lifetimeMs: number;
}

/** The compact JWT. It never carries `nonce` (§2.4), and holds `sub`, `sid` or both. */
export async function signLogoutToken(
	key: SigningKeyRecord,
	claims: LogoutTokenClaims,
): Promise<string> {
	const secret = await importJWK({ ...key.privateJwk }, key.alg);
	return new SignJWT({
		events: { [BACKCHANNEL_LOGOUT_EVENT]: {} },
		...(claims.sid === undefined ? {} : { sid: claims.sid }),
	})
		.setProtectedHeader({ alg: key.alg, typ: 'logout+jwt', kid: key.kid })
		.setIssuer(claims.issuer)
		.setSubject(claims.subject)
		.setAudience(claims.clientId)
		.setIssuedAt(claims.issuedAt)
		.setExpirationTime(new Date(claims.issuedAt.getTime() + claims.lifetimeMs))
		.setJti(crypto.randomUUID())
		.sign(secret);
}
