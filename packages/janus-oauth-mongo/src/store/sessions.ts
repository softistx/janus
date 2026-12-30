import type { OAuthSessionRevocation } from '@softistx/janus-oauth';
import { run } from '../translate';
import type { StoreContext } from './context';
import { closeTokens } from './grants/revoke';
import { keyOf, where } from './scope';
import { spendDevices } from './spend-devices';

/** Writes the tombstone, keeping the later of its two ends. */
async function bury(
	{ collections, partition }: StoreContext,
	sid: string,
	until: Date,
): Promise<void> {
	await collections.endedSessions.updateOne(
		{ _id: keyOf(partition, sid) },
		{
			$max: { expiresAt: new Date(until.getTime()) },
			...(partition === null ? {} : { $setOnInsert: where(partition) }),
		},
		{ upsert: true },
	);
}

/**
 * The `sessionRevocation` capability. Un-transacted by contract: the
 * tombstone is written BEFORE the sweep, so a record stored after the sweep
 * passed is found by whoever wrote it.
 */
export function sessionStore(
	ctx: StoreContext,
): Required<OAuthSessionRevocation> {
	const { codes, endedSessions } = ctx.collections;
	const { partition } = ctx;
	return {
		revokeSession: (sid, { at, until }) =>
			run('revokeSession', async () => {
				await bury(ctx, sid, until);
				// Deleted, never marked consumed: that would read as a replay.
				const deleted = await codes.deleteMany({
					...where(partition),
					sid,
					consumedAt: null,
				});
				const denied = await spendDevices(ctx, { sid });
				const closed = await closeTokens(ctx, { sid }, at);
				return {
					codes: deleted.deletedCount,
					deviceAuthorizations: denied,
					...closed,
				};
			}),
		isSessionRevoked: (sid, now) =>
			run('isSessionRevoked', async () => {
				const found = await endedSessions.findOne({
					_id: keyOf(partition, sid),
					expiresAt: { $gt: now },
				});
				return found !== null;
			}),
	};
}
