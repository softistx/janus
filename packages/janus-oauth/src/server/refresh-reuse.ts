/**
 * A refresh token shown again after its rotation: revoked (RFC 9700 §4.14),
 * unless the opt-in `lifetimes.refreshReuseGrace` still covers it, for a client
 * that refreshed twice at once.
 */

import type { OAuthRefreshTokenRecord } from '../store/types';
import { fail } from './errors';
import { emitOAuthEvent } from './events';
import type { ServerContext } from './options';
import { assertChainStands } from './revoke-chain';
import { SESSION_ENDED, sessionEnded } from './revoke-session';
import { type MintedPair, storeTokens } from './tokens';

/**
 * The most uses `lifetimes.refreshReuseGrace` tolerates of one spent refresh
 * token. Not an option: a client racing itself needs a few. The next use is a
 * plain reuse.
 */
const REFRESH_REUSE_LIMIT = 20;

type SpentToken = Pick<
	OAuthRefreshTokenRecord,
	| 'tokenHash'
	| 'grantId'
	| 'clientId'
	| 'userId'
	| 'sid'
	| 'rotatedAt'
	| 'revokedAt'
	| 'expiresAt'
>;

/** Tells of a spent refresh token shown again, and of what made it not a plain reuse. */
const reportReuse = (
	ctx: ServerContext,
	previous: SpentToken,
	found: { readonly sessionEnded?: true; readonly tolerated?: true } = {},
) =>
	emitOAuthEvent(ctx, {
		type: 'oauth.refresh.reused',
		clientId: previous.clientId,
		userId: previous.userId,
		data: { grantId: previous.grantId, ...found },
	});

/**
 * A spent token of an ended session: its own tokens are swept and the grant,
 * which the user's other sessions share, stands. It may still be a stolen
 * token, so the reuse is told.
 */
export async function refuseIfSessionEnded(
	ctx: ServerContext,
	previous: SpentToken,
	now: Date,
): Promise<void> {
	if (!(await sessionEnded(ctx, previous.sid, now))) return;
	await reportReuse(ctx, previous, { sessionEnded: true });
	throw fail('invalid_grant')(SESSION_ENDED);
}

/**
 * RFC 9700 §4.14: a spent refresh token shown again may be stolen, so the whole
 * grant goes. Not for a token of an ended session.
 */
export async function revokeReused(
	ctx: ServerContext,
	previous: SpentToken,
	now: Date,
): Promise<never> {
	await refuseIfSessionEnded(ctx, previous, now);
	await ctx.store.revokeGrant(previous.grantId, now);
	await reportReuse(ctx, previous);
	throw fail('invalid_grant')(
		'the refresh token was already used; the grant is revoked',
	);
}

/**
 * Whether `lifetimes.refreshReuseGrace` covers this spent token: neither revoked
 * nor lapsed, and rotated no longer ago than the grace. The window runs from the
 * rotation, which a tolerated use leaves as it is. `now` may read a little
 * before `rotatedAt`, two processes' clocks differing: the same bound applies.
 */
export function withinReuseGrace(
	ctx: ServerContext,
	previous: SpentToken,
	now: Date,
): boolean {
	const { rotatedAt, revokedAt, expiresAt } = previous;
	const grace = ctx.refreshReuseGraceMs;
	if (grace === 0 || rotatedAt === null || revokedAt !== null) return false;
	if (expiresAt.getTime() <= now.getTime()) return false;
	return Math.abs(now.getTime() - rotatedAt.getTime()) <= grace;
}

/**
 * A tolerated use: a second pair of the same grant beside the successor, with
 * the spent token's absolute cap, read back like a rotation. A token has
 * `REFRESH_REUSE_LIMIT` of them, counted by the store; past them the use is a
 * plain reuse.
 */
export async function issueTolerated(
	ctx: ServerContext,
	previous: SpentToken,
	tokens: MintedPair,
	now: Date,
): Promise<void> {
	await refuseIfSessionEnded(ctx, previous, now);
	// Claimed before the pair is stored, so a refused claim stores nothing. A
	// claim whose pair then fails to be written stays spent.
	const claimed = await ctx.store.claimRefreshReuse?.(
		previous.tokenHash,
		REFRESH_REUSE_LIMIT,
	);
	if (claimed !== true) {
		// Refused because its chain was revoked meanwhile: only that chain goes.
		await assertChainStands(ctx, previous.tokenHash, now);
		return revokeReused(ctx, previous, now);
	}
	await storeTokens(ctx, tokens, previous.grantId, now);
	await assertChainStands(ctx, previous.tokenHash, now);
	await reportReuse(ctx, previous, { tolerated: true });
}
