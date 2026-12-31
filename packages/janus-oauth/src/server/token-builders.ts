/** Building the access and the refresh token of a grant, each with its hashed record; nothing is stored here. */

import { randomUUID } from 'node:crypto';
import type { Id } from '@softistx/janus';
import {
	actClaim,
	currentSigningKey,
	extraAccessTokenClaims,
	signAccessToken,
} from '../jwt/sign';
import type { SigningKeyRecord } from '../keys/types';
import { hashOAuthSecret, mintOAuthSecret } from '../secrets';
import type {
	OAuthAccessTokenRecord,
	OAuthOpenIdFields,
	OAuthRefreshTokenRecord,
	OAuthTokenActor,
} from '../store/types';
import { narrowedAccessScopes } from './access-token-scopes';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import { clientSubject } from './client-subject';
import type { ServerContext } from './options';

export interface TokenBasis extends OAuthOpenIdFields {
	readonly grantId: string;
	readonly userId: Id;
	readonly clientId: string;
	readonly resource: string;
	/**
	 * The chain both tokens belong to; `undefined` for a record without one. A
	 * required key, so that no caller forgets it: a token outside its chain
	 * survives the chain's revocation.
	 */
	readonly chainId: string | undefined;
	/** The scopes of the refresh token (and of the access token unless `accessScopes` narrows it). */
	readonly scopes: readonly string[];
	/** A narrower set for the access token only (RFC 6749 §6). */
	readonly accessScopes?: readonly string[];
	/** The authorization details (RFC 9396) of the refresh token, and of the access token unless `accessAuthorizationDetails` narrows it; absent means none. */
	readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
	/** A narrower set for the access token only (RFC 9396 §6.1). */
	readonly accessAuthorizationDetails?: readonly OAuthAuthorizationDetail[];
	readonly now: Date;
	/** The key to sign with (JWT format); resolved here when omitted. Resolve it before consuming anything. */
	readonly signingKey?: SigningKeyRecord;
	/** The cap of the refresh chain; the sliding expiry never passes it. */
	readonly absoluteExpiresAt: Date;
	/** The DPoP key the access token is bound to (`cnf.jkt`, RFC 9449 §6): the key the request proved. */
	readonly jkt?: string;
	/** The DPoP key the refresh token is bound to: a public client's, held across rotations. */
	readonly refreshJkt?: string;
	/** The access token's lifetime, when shorter than the server's (a token exchange never outlives its subject token). */
	readonly lifetimeMs?: number;
	/** Who acts for the user: set on a delegated token exchange, written to the record and to `act`. */
	readonly actor?: OAuthTokenActor;
}

/** The OpenID fields a record carries, only the ones it has. */
export function openIdOf(record: OAuthOpenIdFields): OAuthOpenIdFields {
	return {
		...(record.nonce === undefined ? {} : { nonce: record.nonce }),
		...(record.authTime === undefined ? {} : { authTime: record.authTime }),
		...(record.amr === undefined ? {} : { amr: [...record.amr] }),
		...(record.acr === undefined ? {} : { acr: record.acr }),
		...(record.sid === undefined ? {} : { sid: record.sid }),
	};
}

/** Mints the access token and its hashed record; stores nothing. */
export async function buildAccess(
	ctx: ServerContext,
	basis: TokenBasis,
): Promise<{ accessToken: string; record: OAuthAccessTokenRecord }> {
	// The hook only narrows: the refresh token keeps `basis.scopes`, the upper bound.
	const accessScopes = await narrowedAccessScopes(ctx.accessTokenScopes, {
		subject: basis.userId,
		...clientSubject(basis),
		clientId: basis.clientId,
		audience: basis.resource,
		scopes: basis.accessScopes ?? basis.scopes,
	});
	const accessDetails =
		basis.accessAuthorizationDetails ?? basis.authorizationDetails ?? [];
	const accessExpiresAt = new Date(
		basis.now.getTime() + (basis.lifetimeMs ?? ctx.accessTokenMs),
	);
	// A JWT is the access token; its record still holds the hash, so the store port is the same.
	const accessToken =
		ctx.signingKeys === null
			? mintOAuthSecret()
			: await signAccessToken(
					basis.signingKey ??
						(await currentSigningKey(ctx.signingKeys, basis.now)),
					{
						issuer: ctx.issuer,
						subject: basis.userId,
						audience: basis.resource,
						clientId: basis.clientId,
						scopes: accessScopes,
						authorizationDetails: accessDetails,
						jti: randomUUID(),
						issuedAt: basis.now,
						expiresAt: accessExpiresAt,
					},
					{
						...(await extraAccessTokenClaims(ctx.accessTokenClaims, {
							subject: basis.userId,
							...clientSubject(basis),
							clientId: basis.clientId,
							scopes: accessScopes,
							audience: basis.resource,
							authorizationDetails: structuredClone([...accessDetails]),
							...(basis.authTime === undefined
								? {}
								: { authTime: new Date(basis.authTime.getTime()) }),
							...(basis.acr === undefined ? {} : { acr: basis.acr }),
							...(basis.amr === undefined ? {} : { amr: [...basis.amr] }),
						})),
						...(basis.jkt === undefined ? {} : { cnf: { jkt: basis.jkt } }),
						...(basis.actor === undefined
							? {}
							: { act: actClaim(basis.actor) }),
					},
				);
	return {
		accessToken,
		record: {
			...sharedFields(basis),
			scopes: accessScopes,
			...detailsOf(accessDetails),
			tokenHash: hashOAuthSecret(accessToken),
			expiresAt: accessExpiresAt,
			...(basis.jkt === undefined ? {} : { jkt: basis.jkt }),
			...(basis.actor === undefined ? {} : { actor: basis.actor }),
		},
	};
}

/** Mints the refresh token and its hashed record; stores nothing. */
export function buildRefresh(
	ctx: ServerContext,
	basis: TokenBasis,
): { refreshToken: string; record: OAuthRefreshTokenRecord } {
	const refreshToken = mintOAuthSecret();
	return {
		refreshToken,
		record: {
			...sharedFields(basis),
			...detailsOf(basis.authorizationDetails ?? []),
			tokenHash: hashOAuthSecret(refreshToken),
			expiresAt: new Date(
				Math.min(
					basis.now.getTime() + ctx.refreshMs,
					basis.absoluteExpiresAt.getTime(),
				),
			),
			absoluteExpiresAt: basis.absoluteExpiresAt,
			rotatedAt: null,
			...(basis.refreshJkt === undefined ? {} : { jkt: basis.refreshJkt }),
		},
	};
}

/** The record's `authorizationDetails` field: a deep copy, and no key when there are none. */
const detailsOf = (details: readonly OAuthAuthorizationDetail[]) =>
	details.length === 0
		? {}
		: { authorizationDetails: structuredClone([...details]) };

const sharedFields = (basis: TokenBasis) => ({
	...openIdOf(basis),
	grantId: basis.grantId,
	...(basis.chainId === undefined ? {} : { chainId: basis.chainId }),
	userId: basis.userId,
	clientId: basis.clientId,
	resource: basis.resource,
	scopes: [...basis.scopes],
	createdAt: basis.now,
	revokedAt: null,
});
