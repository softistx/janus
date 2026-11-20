/** Signing a JWT access token (RFC 9068) with the store's current key. */

import { importJWK, SignJWT } from 'jose';
import type { SigningKeyStore } from '../keys/store';
import type { SigningKeyRecord } from '../keys/types';
import type { OAuthAuthorizationDetail } from '../server/authorization-details/types';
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
	/** The `authorization_details` claim (RFC 9396 §9.1): written only when there are some. */
	readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
	readonly jti: string;
	readonly issuedAt: Date;
	readonly expiresAt: Date;
}

/** The claims the server owns: a hook's claim of one of these names is refused. */
export const RESERVED_ACCESS_TOKEN_CLAIMS = [
	'iss',
	'sub',
	'aud',
	'exp',
	'iat',
	'nbf',
	'jti',
	'client_id',
	'scope',
	'cnf',
	'act',
	'may_act',
	'authorization_details',
] as const;

/** The `act` claim of a delegated access token (RFC 8693 §4.1): who acts, and through which client. */
export function actClaim(actor: {
	readonly sub: string;
	readonly clientId?: string;
}): { readonly sub: string; readonly client_id?: string } {
	return {
		sub: actor.sub,
		...(actor.clientId === undefined ? {} : { client_id: actor.clientId }),
	};
}

/** What the `accessTokens.claims` hook is given: data only. */
export interface AccessTokenClaimsContext {
	/** The user's id (the client's id for a client-only token, see `subjectType`): the `sub` claim. */
	readonly subject: string;
	/**
	 * Whom the token is about: `'client'` for a `client_credentials` token
	 * (`subject` is then the client id, there is no user, and the
	 * `authTime`, `acr` and `amr` are absent), `'user'` for every other grant.
	 * Absent means `'user'`.
	 */
	readonly subjectType?: 'user' | 'client';
	readonly clientId: string;
	/** The scopes of this access token. */
	readonly scopes: readonly string[];
	/** The resource the token is for: the `aud` claim. */
	readonly audience: string;
	/**
	 * The authorization details (RFC 9396) the token holds: its
	 * `authorization_details` claim, `[]` for none. A copy; the hook cannot set
	 * the claim itself.
	 */
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
	/**
	 * When the user last proved who they are, as the grant carries it (the
	 * ID token's `auth_time`). Absent when the approval gave none. A copy.
	 */
	readonly authTime?: Date;
	/** The Authentication Context Class Reference reached (`acr`); absent when none. */
	readonly acr?: string;
	/** The authentication methods used (`amr`), in order; absent when none. A copy. */
	readonly amr?: readonly string[];
}

/**
 * The extra claims for one access token, or nothing. A promise is awaited.
 * Called on every issue and every refresh, so a claim is as fresh as the
 * token. Returning a reserved claim (`RESERVED_ACCESS_TOKEN_CLAIMS`) rejects
 * the request with a `TypeError` and no token is stored; a hook that throws
 * does the same.
 */
export type AccessTokenClaimsHook = (
	context: AccessTokenClaimsContext,
) =>
	| Readonly<Record<string, unknown>>
	| undefined
	| Promise<Readonly<Record<string, unknown>> | undefined>;

/** The hook's claims, refused when they name a reserved claim or are not an object. */
export async function extraAccessTokenClaims(
	hook: AccessTokenClaimsHook | null,
	context: AccessTokenClaimsContext,
): Promise<Readonly<Record<string, unknown>>> {
	if (hook === null) return {};
	const extra = await hook(context);
	if (extra === undefined) return {};
	if (typeof extra !== 'object' || extra === null || Array.isArray(extra)) {
		throw new TypeError(
			'createOAuthServer: accessTokens.claims must return an object or nothing',
		);
	}
	for (const name of RESERVED_ACCESS_TOKEN_CLAIMS) {
		if (Object.hasOwn(extra, name)) {
			throw new TypeError(
				`createOAuthServer: accessTokens.claims cannot set the reserved claim '${name}'`,
			);
		}
	}
	return extra;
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
	extra: Readonly<Record<string, unknown>> = {},
): Promise<string> {
	const secret = await importJWK({ ...key.privateJwk }, key.alg);
	const details = claims.authorizationDetails ?? [];
	return new SignJWT({
		...extra,
		client_id: claims.clientId,
		scope: claims.scopes.join(' '),
		...(details.length === 0
			? {}
			: { authorization_details: structuredClone([...details]) }),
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
