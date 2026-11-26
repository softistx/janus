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
 * key stands.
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
	let claimed: ApiKeyRecord | null;
	try {
		claimed = await claim.update(old.id, {
			expiresAt: new Date(ends),
			replacedBy: newId,
			expiryNotifiedAt: now,
		});
	} catch (error) {
		const again = await keys.findApiKey(old.id).catch(() => null);
		if (again?.replacedBy === newId) return again;
		throw error;
	}
	if (claimed === null) throw notStanding(where);
	return claimed;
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
