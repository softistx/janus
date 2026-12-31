/** Minting the tokens of a grant (a pair, or an access token alone) and storing them: shared by the code and device exchanges and the refresh rotation. */

import type { Id } from '@softistx/janus';
import { currentSigningKey } from '../jwt/sign';
import type { SigningKeyRecord } from '../keys/types';
import type {
	OAuthAccessTokenRecord,
	OAuthOpenIdFields,
	OAuthRefreshTokenRecord,
	OAuthTokenActor,
	OAuthTokenPair,
} from '../store/types';
import { assertTokenDetailsStored } from './authorization-details/stored';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import { mintChainId } from './chain-id';
import { assertBoundStored } from './dpop/bound-store';
import { OAuthError } from './errors';
import type { ServerContext } from './options';
import { assertSessionStands } from './revoke-session';
import {
	buildAccess,
	buildRefresh,
	openIdOf,
	type TokenBasis,
} from './token-builders';
import { usableGrant } from './usable-grant';

export interface MintedTokens {
	readonly accessToken: string;
	/** `null` when none was minted: the client has no refresh grant. */
	readonly refreshToken: string | null;
	/** The records, hashed, for the store. */
	readonly pair: {
		readonly accessToken: OAuthAccessTokenRecord;
		readonly refreshToken: OAuthRefreshTokenRecord | null;
	};
}

/** A full pair, the shape a rotation stores. */
export interface MintedPair extends MintedTokens {
	readonly refreshToken: string;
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

/** The tokens for a grant a consumed code or an approved device authorization opens: a pair, or an access token alone when `refresh` is false, with the refresh chain capped from `now`. */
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
	binding: { readonly jkt?: string; readonly refreshJkt?: string },
	options: {
		readonly refresh: boolean;
		/**
		 * `'new'` for a sign-in (a code or a device exchange), which opens a chain;
		 * otherwise the chain inherited, `undefined` when there is none. Never
		 * `'new'` for a token born of another one.
		 */
		readonly chain: 'new' | { readonly chainId: string | undefined };
		/** The standing details the grant holds for these tokens (the refresh token's). */
		readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
		/** A narrower set for the access token only, as the client asked (RFC 9396 §6.1). */
		readonly accessAuthorizationDetails?: readonly OAuthAuthorizationDetail[];
		/** A token exchange: who acts, and the access token's shorter lifetime. */
		readonly actor?: OAuthTokenActor;
		readonly lifetimeMs?: number;
	},
): Promise<MintedTokens> {
	const basis: TokenBasis = {
		grantId: stored.grantId,
		userId: stored.userId,
		clientId: stored.clientId,
		resource: stored.resource,
		chainId: options.chain === 'new' ? mintChainId(now) : options.chain.chainId,
		scopes,
		...openIdOf(stored),
		now,
		...(signingKey === undefined ? {} : { signingKey }),
		absoluteExpiresAt: new Date(now.getTime() + ctx.refreshMaxMs),
		...binding,
		...(options.authorizationDetails === undefined
			? {}
			: { authorizationDetails: options.authorizationDetails }),
		...(options.accessAuthorizationDetails === undefined
			? {}
			: {
					accessAuthorizationDetails: options.accessAuthorizationDetails,
				}),
		...(options.actor === undefined ? {} : { actor: options.actor }),
		...(options.lifetimeMs === undefined
			? {}
			: { lifetimeMs: options.lifetimeMs }),
	};
	return options.refresh
		? buildTokens(ctx, basis)
		: buildAccessOnly(ctx, basis);
}

/** An access token alone, for a client that has no refresh grant. */
async function buildAccessOnly(
	ctx: ServerContext,
	basis: TokenBasis,
): Promise<MintedTokens> {
	const access = await buildAccess(ctx, basis);
	return {
		accessToken: access.accessToken,
		refreshToken: null,
		pair: { accessToken: access.record, refreshToken: null },
	};
}

/** Mints an access and a refresh token and their hashed records; stores nothing. */
export async function buildTokens(
	ctx: ServerContext,
	basis: TokenBasis,
): Promise<MintedPair> {
	const access = await buildAccess(ctx, basis);
	const refresh = buildRefresh(ctx, basis);
	return {
		accessToken: access.accessToken,
		refreshToken: refresh.refreshToken,
		pair: { accessToken: access.record, refreshToken: refresh.record },
	};
}

/**
 * Stores the minted tokens, then re-reads the grant: a revoke may have run between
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
	if (tokens.pair.refreshToken !== null) {
		await ctx.store.insertRefreshToken(tokens.pair.refreshToken);
	}
	// After both writes: a session ended meanwhile takes what was just stored.
	await assertSessionStands(ctx, tokens.pair.accessToken.sid, now);
	await assertBoundStored(ctx, tokens.pair);
	await assertTokenDetailsStored(ctx, tokens.pair);
	const after = usableGrant(await ctx.store.findGrant(grantId), 'findGrant');
	if (after === null || after.revokedAt !== null) {
		await ctx.store.revokeGrant(grantId, now);
		throw new OAuthError('invalid_grant', 'the grant was revoked');
	}
}
