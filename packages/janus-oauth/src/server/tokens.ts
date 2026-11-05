/** Minting a pair of tokens: shared by the code exchange and the refresh rotation. */

import type { Id } from '@softistx/janus';
import { hashOAuthSecret, mintOAuthSecret } from '../secrets';
import type { OAuthTokenPair } from '../store/types';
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
	/** The cap of the refresh chain; the sliding expiry never passes it. */
	readonly absoluteExpiresAt: Date;
}

export interface MintedTokens {
	readonly accessToken: string;
	readonly refreshToken: string;
	/** The records, hashed, for the store. */
	readonly pair: OAuthTokenPair;
}

/** Mints an access and a refresh token and their hashed records; stores nothing. */
export function buildTokens(
	ctx: ServerContext,
	basis: TokenBasis,
): MintedTokens {
	const accessToken = mintOAuthSecret();
	const refreshToken = mintOAuthSecret();
	const at = basis.now.getTime();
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
				scopes: [...(basis.accessScopes ?? basis.scopes)],
				tokenHash: hashOAuthSecret(accessToken),
				expiresAt: new Date(at + ctx.accessTokenMs),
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
