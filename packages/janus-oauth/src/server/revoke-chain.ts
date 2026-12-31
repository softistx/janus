/**
 * Ending one chain of a grant's tokens (the store's `chainRevocation`
 * capability): what revoking a refresh token does, and the reads that keep a
 * token born while it ran from outliving it.
 */

import type {
	OAuthAccessTokenRecord,
	OAuthRefreshTokenRecord,
	OAuthTokenChain,
} from '../store/types';
import { chainBirth } from './chain-id';
import { OAuthError } from './errors';
import { emitOAuthEvent } from './events';
import type { ServerContext } from './options';
import { closeAsRead } from './replace-grant';

/** The chain a token record belongs to. */
const chainOf = (token: OAuthRefreshTokenRecord): OAuthTokenChain => ({
	grantId: token.grantId,
	...(token.chainId === undefined ? {} : { chainId: token.chainId }),
});

/**
 * The revocation of a refresh token its client owns: the chain it belongs to,
 * and the grant once nothing is left on it. The whole grant is revoked for a
 * token without a `chainId` (older than chains, or a store that drops it) and
 * with a store without the capability.
 */
export async function revokeRefreshChain(
	ctx: ServerContext,
	token: OAuthRefreshTokenRecord,
	now: Date,
): Promise<void> {
	if (ctx.store.revokeTokenChain === undefined || token.chainId === undefined) {
		await ctx.store.revokeGrant(token.grantId, now);
		return reportGrantRevoked(ctx, token);
	}
	// The presented token first: a rotation of it loses against this write.
	await ctx.store.revokeRefreshToken(token.tokenHash, now);
	const { accessTokens, refreshTokens, standing } =
		await ctx.store.revokeTokenChain(chainOf(token), now);
	if (standing === 0 && (await closeUnused(ctx, token, now))) {
		return reportGrantRevoked(ctx, token);
	}
	await emitOAuthEvent(ctx, {
		type: 'oauth.chain.revoked',
		clientId: token.clientId,
		userId: token.userId,
		data: { grantId: token.grantId, accessTokens, refreshTokens },
	});
}

/**
 * Closes the grant of a chain that left no token on it, unless it was consented
 * again since the chain was born: a code not exchanged yet lives under it. An
 * id that tells no birth is judged by the presented token's age, which a
 * rotation makes later. `false` when the grant is kept. Two consents pending
 * before either exchange are not told apart: the second dates before the first
 * code's chain, so revoking that chain closes the grant, which fails closed.
 */
async function closeUnused(
	ctx: ServerContext,
	token: OAuthRefreshTokenRecord,
	now: Date,
): Promise<boolean> {
	const grant = await ctx.store.findGrant(token.grantId);
	if (grant === null) return false;
	const born =
		(token.chainId === undefined ? null : chainBirth(token.chainId)) ??
		token.createdAt;
	const consentedSince =
		grant.revokedAt === null && grant.updatedAt.getTime() > born.getTime();
	if (consentedSince || !(await closeAsRead(ctx, grant, now))) return false;
	// Also on a grant closed already: a call that failed here is retried.
	await ctx.store.revokeGrant(token.grantId, now);
	return true;
}

function reportGrantRevoked(
	ctx: ServerContext,
	token: OAuthRefreshTokenRecord,
): Promise<void> {
	return emitOAuthEvent(ctx, {
		type: 'oauth.grant.revoked',
		clientId: token.clientId,
		userId: token.userId,
		data: { grantId: token.grantId, reason: 'token' },
	});
}

/**
 * Called once a pair born of the refresh token `parentHash` is stored: a
 * revocation of its chain that ran meanwhile may have missed the pair, so the
 * chain is swept again and nothing is handed out.
 */
export async function assertChainStands(
	ctx: ServerContext,
	parentHash: string,
	now: Date,
): Promise<void> {
	if (ctx.store.revokeTokenChain === undefined) return;
	const parent = await ctx.store.findRefreshToken(parentHash);
	if (parent === null || parent.revokedAt === null) return;
	await ctx.store.revokeTokenChain(chainOf(parent), now);
	throw new OAuthError('invalid_grant', 'the refresh token was revoked');
}

/**
 * Called once a token exchanged from `subjectHash` is stored: a subject revoked
 * meanwhile takes the new token. Only that one: an access token is revoked
 * alone too, which says nothing of its chain.
 */
export async function assertSubjectStands(
	ctx: ServerContext,
	subjectHash: string,
	issued: OAuthAccessTokenRecord,
	now: Date,
): Promise<void> {
	if (ctx.store.revokeTokenChain === undefined) return;
	const subject = await ctx.store.findAccessToken(subjectHash);
	if (subject === null || subject.revokedAt === null) return;
	await ctx.store.revokeAccessToken(issued.tokenHash, now);
	throw new OAuthError('invalid_grant', 'the subject token was revoked');
}
