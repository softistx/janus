/**
 * A session that ended: `server.revokeSession`, and the check every write of a
 * record carrying its `sid` makes afterwards.
 *
 * The order closes the race between the two. `revokeSession` writes the
 * tombstone and then sweeps; a request writes its record and then reads the
 * tombstone. A record the sweep missed was written after the tombstone, so the
 * request finds it, sweeps again and hands nothing out.
 */

import type { OAuthSessionRevocationCounts } from '../store/types';
import { OAuthError } from './errors';
import { emitOAuthEvent } from './events';
import type { ServerContext } from './options';

/**
 * How long a store keeps refusing an ended `sid`: 24 hours. The tombstone only
 * has to outlive the requests in flight when the session ended.
 */
export const SESSION_TOMBSTONE_MS = 24 * 60 * 60 * 1000;

/** What a request is told when the session it acts for ended under it. */
export const SESSION_ENDED = 'the session was ended';

const tombstone = (at: Date) => ({
	at,
	until: new Date(at.getTime() + SESSION_TOMBSTONE_MS),
});

export async function revokeSession(
	ctx: ServerContext,
	sid: string,
): Promise<OAuthSessionRevocationCounts> {
	if (typeof sid !== 'string' || sid === '') {
		throw new TypeError('revokeSession: sid must be a non-empty string');
	}
	if (ctx.store.revokeSession === undefined) {
		throw new TypeError('the store has no revokeSession() method');
	}
	const counts = await ctx.store.revokeSession(sid, tombstone(ctx.clock.now()));
	await emitOAuthEvent(ctx, {
		type: 'oauth.session.revoked',
		data: { sid, ...counts },
	});
	return counts;
}

/**
 * Whether `sid` ended; call it **after** writing a record that carries it. When
 * it did, what was just written is swept before this answers `true`. `false`
 * for a record with no `sid` and for a store without the capability.
 */
export async function sessionEnded(
	ctx: ServerContext,
	sid: string | undefined,
	now: Date,
): Promise<boolean> {
	if (sid === undefined) return false;
	const { isSessionRevoked, revokeSession: sweep } = ctx.store;
	if (isSessionRevoked === undefined || sweep === undefined) return false;
	if (!(await isSessionRevoked.call(ctx.store, sid, now))) return false;
	await sweep.call(ctx.store, sid, tombstone(now));
	return true;
}

/** `sessionEnded`, as the token endpoint refuses it: `invalid_grant`. */
export async function assertSessionStands(
	ctx: ServerContext,
	sid: string | undefined,
	now: Date,
): Promise<void> {
	if (await sessionEnded(ctx, sid, now)) {
		throw new OAuthError('invalid_grant', SESSION_ENDED);
	}
}
