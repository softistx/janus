/** Minting a pair of tokens: shared by the code exchange and the refresh rotation. */

import { randomUUID } from 'node:crypto';
import type { Id } from '@softistx/janus';
import {
	currentSigningKey,
	extraAccessTokenClaims,
	signAccessToken,
} from '../jwt/sign';
import type { SigningKeyRecord } from '../keys/types';
import { hashOAuthSecret, mintOAuthSecret } from '../secrets';
import type { OAuthOpenIdFields, OAuthTokenPair } from '../store/types';
import { assertBoundStored } from './dpop/bound-store';
import { OAuthError } from './errors';
import type { ServerContext } from './options';

export interface TokenBasis extends OAuthOpenIdFields {
	readonly grantId: string;
	readonly userId: Id;
	readonly clientId: string;
	readonly resource: string;
	/** The scopes of the refresh token (and of the access token unless `accessScopes` narrows it). */
	readonly scopes: readonly string[];
	/** A narrower set for the access token only (RFC 6749 §6). */
	readonly accessScopes?: readonly string[];
	readonly now: Date;
	/** The key to sign with (JWT format); resolved here when omitted. Resolve it before consuming anything. */
	readonly signingKey?: SigningKeyRecord;
	/** The cap of the refresh chain; the sliding expiry never passes it. */
	readonly absoluteExpiresAt: Date;
	/** The DPoP key the access token is bound to (`cnf.jkt`, RFC 9449 §6): the key the request proved. */
	readonly jkt?: string;
	/** The DPoP key the refresh token is bound to: a public client's, held across rotations. */
	readonly refreshJkt?: string;
}

export interface MintedTokens {
	readonly accessToken: string;
	/** `null` when none was minted (always set for now). */
	readonly refreshToken: string | null;
	/** The records, hashed, for the store. */
	readonly pair: OAuthTokenPair;
}

/** The current signing key when access tokens are JWTs, else `undefined`; resolve it before consuming anything. */
export async function signingKeyFor(
	ctx: ServerContext,
	now: Date,
): Promise<SigningKeyRecord | undefined> {
	return ctx.signingKeys === null
		? undefined
		: await currentSigningKey(ctx.signingKeys, now);
}

/** The token pair for a grant a consumed code or an approved device authorization opens, with the refresh chain capped from `now`. */
export function mintForGrant(
	ctx: ServerContext,
	stored: {
		readonly grantId: string;
		readonly userId: Id;
		readonly clientId: string;
		readonly resource: string;
	} & OAuthOpenIdFields,
	scopes: readonly string[],
	signingKey: SigningKeyRecord | undefined,
	now: Date,
	binding: { readonly jkt?: string; readonly refreshJkt?: string } = {},
): Promise<MintedTokens> {
	return buildTokens(ctx, {
		grantId: stored.grantId,
		userId: stored.userId,
		clientId: stored.clientId,
		resource: stored.resource,
		scopes,
		...openIdOf(stored),
		now,
		...(signingKey === undefined ? {} : { signingKey }),
		absoluteExpiresAt: new Date(now.getTime() + ctx.refreshMaxMs),
		...binding,
	});
}

/** The OpenID fields a record carries, only the ones it has. */
export function openIdOf(record: OAuthOpenIdFields): OAuthOpenIdFields {
	return {
		...(record.nonce === undefined ? {} : { nonce: record.nonce }),
		...(record.authTime === undefined ? {} : { authTime: record.authTime }),
		...(record.amr === undefined ? {} : { amr: [...record.amr] }),
		...(record.acr === undefined ? {} : { acr: record.acr }),
	};
}

/** Mints an access and a refresh token and their hashed records; stores nothing. */
export async function buildTokens(
	ctx: ServerContext,
	basis: TokenBasis,
): Promise<MintedTokens> {
	const refreshToken = mintOAuthSecret();
	const at = basis.now.getTime();
	const accessScopes = [...(basis.accessScopes ?? basis.scopes)];
	const accessExpiresAt = new Date(at + ctx.accessTokenMs);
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
						jti: randomUUID(),
						issuedAt: basis.now,
						expiresAt: accessExpiresAt,
					},
					{
						...(await extraAccessTokenClaims(ctx.accessTokenClaims, {
							subject: basis.userId,
							clientId: basis.clientId,
							scopes: accessScopes,
							audience: basis.resource,
						})),
						...(basis.jkt === undefined ? {} : { cnf: { jkt: basis.jkt } }),
					},
				);
	const shared = {
		...openIdOf(basis),
		grantId: basis.grantId,
		userId: basis.userId,
		clientId: basis.clientId,
		resource: basis.resource,
		scopes: [...basis.scopes],
		createdAt: basis.now,
		revokedAt: null,
	};
	return {
		accessToken,
		refreshToken,
		pair: {
			accessToken: {
				...shared,
				scopes: accessScopes,
				tokenHash: hashOAuthSecret(accessToken),
				expiresAt: accessExpiresAt,
				...(basis.jkt === undefined ? {} : { jkt: basis.jkt }),
			},
			refreshToken: {
				...shared,
				tokenHash: hashOAuthSecret(refreshToken),
				expiresAt: new Date(
					Math.min(at + ctx.refreshMs, basis.absoluteExpiresAt.getTime()),
				),
				absoluteExpiresAt: basis.absoluteExpiresAt,
				rotatedAt: null,
				...(basis.refreshJkt === undefined ? {} : { jkt: basis.refreshJkt }),
			},
		},
	};
}

/**
 * Stores a minted pair, then re-reads the grant: a revoke may have run between
 * the grant check and the inserts, missing the pair just stored. Then the
 * grant is revoked again and the exchange is `invalid_grant`.
 */
export async function storeTokens(
	ctx: ServerContext,
	tokens: MintedTokens,
	grantId: string,
	now: Date,
): Promise<void> {
	await ctx.store.insertAccessToken(tokens.pair.accessToken);
	await ctx.store.insertRefreshToken(tokens.pair.refreshToken);
	await assertBoundStored(ctx, tokens.pair);
	const after = await ctx.store.findGrant(grantId);
	if (after === null || after.revokedAt !== null) {
		await ctx.store.revokeGrant(grantId, now);
		throw new OAuthError('invalid_grant', 'the grant was revoked');
	}
}
