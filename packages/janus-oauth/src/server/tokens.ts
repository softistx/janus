/** Minting a pair of tokens: shared by the code exchange and the refresh rotation. */

import { randomUUID } from 'node:crypto';
import type { Id } from '@softistx/janus';
import { currentSigningKey, signAccessToken } from '../jwt/sign';
import type { SigningKeyRecord } from '../keys/types';
import { hashOAuthSecret, mintOAuthSecret } from '../secrets';
import type { OAuthCodeRecord, OAuthTokenPair } from '../store/types';
import type { OAuthTokenResponse } from './exchange';
import type { ServerContext } from './options';

export interface TokenBasis {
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
}

export interface MintedTokens {
	readonly accessToken: string;
	readonly refreshToken: string;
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

/** The token pair for a consumed authorization code, with the refresh chain capped from `now`. */
export function mintForCode(
	ctx: ServerContext,
	stored: OAuthCodeRecord,
	scopes: readonly string[],
	signingKey: SigningKeyRecord | undefined,
	now: Date,
): Promise<MintedTokens> {
	return buildTokens(ctx, {
		grantId: stored.grantId,
		userId: stored.userId,
		clientId: stored.clientId,
		resource: stored.resource,
		scopes,
		now,
		...(signingKey === undefined ? {} : { signingKey }),
		absoluteExpiresAt: new Date(now.getTime() + ctx.refreshMaxMs),
	});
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
				);
	const shared = {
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
			},
			refreshToken: {
				...shared,
				tokenHash: hashOAuthSecret(refreshToken),
				expiresAt: new Date(
					Math.min(at + ctx.refreshMs, basis.absoluteExpiresAt.getTime()),
				),
				absoluteExpiresAt: basis.absoluteExpiresAt,
				rotatedAt: null,
			},
		},
	};
}

/** The token endpoint's answer (RFC 6749 §5.1) for freshly minted tokens. */
export function tokenResponse(
	ctx: ServerContext,
	tokens: MintedTokens,
	scopes: readonly string[],
): OAuthTokenResponse {
	return {
		access_token: tokens.accessToken,
		token_type: 'Bearer',
		expires_in: Math.floor(ctx.accessTokenMs / 1000),
		refresh_token: tokens.refreshToken,
		scope: scopes.join(' '),
	};
}
