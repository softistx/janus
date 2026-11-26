/** What `apiKeys.rotateOwned` does once the new key is stored: claim the old key, then end it at once when there is no grace. */

import type { Context } from '../context';
import type { ApiKeyBound, ApiKeyRecord, ApiKeyStore } from '../port/types';
import type { Principal } from '../types';
import { checkCreatorStands } from './create/checks';
import { limitReached } from './create/service-checks';
import { notStanding } from './edit-checks';
import { countOwnedStanding } from './owned';

/** What the claim needs: the stores, the old key, the new key's id and the grace. */
export interface Claim {
	readonly context: Context;
	readonly keys: ApiKeyStore;
	readonly update: NonNullable<ApiKeyStore['updateApiKey']>;
	readonly current: Principal<{ readonly id: string; readonly type: string }>;
	readonly userId: string;
	readonly bound: ApiKeyBound;
	readonly maxActive: number;
	readonly old: ApiKeyRecord;
	readonly newId: string;
	readonly graceMs: number;
	readonly where: string;
}

/**
 * The checks that follow the insert (the count guards the race, the creator
 * still stands), then the one write that replaces the old key: the store
 * writes `replacedBy` once, so one rotation wins. A write that fails may
 * still have landed: the old key is read again, and a claim that names the new
 * key stands. When the read fails too, or shows another claim, the write's own
 * error is rethrown and the caller revokes the new key (`settleInsert`). Then:
 * (a) the write had landed and the read-back failed: the new key is revoked and
 * the old key stays replaced by it until its grace ends; (b) that revoke fails
 * too: `settleInsert` only warns (`JANUS_API_KEY_REVOKE_FAILED`), so the new key
 * stays standing with a token nobody holds, to be found with `listOwned` and
 * revoked with `revokeOwned`.
 */
export async function claimOld(claim: Claim): Promise<ApiKeyRecord> {
	const { context, keys, old, newId, where } = claim;
	const standing = await countOwnedStanding(
		keys,
		claim.bound,
		context.clock.now(),
		claim.maxActive + 1,
		where,
		old.id,
	);
	if (standing > claim.maxActive) throw limitReached(claim.maxActive, where);
	await checkCreatorStands(context, claim.current, claim.userId, where);

	const now = context.clock.now();
	const ends = Math.min(
		old.expiresAt?.getTime() ?? Number.POSITIVE_INFINITY,
		now.getTime() + claim.graceMs,
	);
	const [written] = await Promise.allSettled([
		claim.update(old.id, {
			expiresAt: new Date(ends),
			replacedBy: newId,
			expiryNotifiedAt: now,
		}),
	]);
	if (written.status === 'rejected') {
		// The write may have landed before it failed: a claim naming the new key stands.
		const [read] = await Promise.allSettled([keys.findApiKey(old.id)]);
		if (read.status === 'fulfilled' && read.value?.replacedBy === newId) {
			return read.value;
		}
		throw written.reason;
	}
	if (written.value === null) throw notStanding(where);
	return written.value;
}

/** With no grace, the claimed key is revoked at once; a failed revoke only leaves it lapsed and unmarked. */
export async function endAtOnce(
	context: Context,
	keys: ApiKeyStore,
	previous: ApiKeyRecord,
): Promise<ApiKeyRecord> {
	const revokedAt = context.clock.now();
	const [revoked] = await Promise.allSettled([
		keys.revokeApiKey(previous.id, revokedAt),
	]);
	if (revoked.status === 'rejected') {
		process.emitWarning(
			'janus: a replaced service key could not be marked revoked; it has lapsed',
			{ code: 'JANUS_API_KEY_REVOKE_FAILED' },
		);
	}
	return revoked.status === 'fulfilled' && revoked.value
		? { ...previous, revokedAt }
		: previous;
}
