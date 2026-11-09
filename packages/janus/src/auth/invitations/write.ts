/** One write under a version, told apart from the race that moved it. */

import { StoreConflict } from '../../errors/janus-error';
import type {
	InvitationPatch,
	InvitationRecord,
	InvitationStore,
} from '../port/types';

/** What {@link writeUnderVersion} answers: the record as written (`null` when it is gone), or that the version moved. */
export type Written =
	| { readonly moved: false; readonly record: InvitationRecord | null }
	| { readonly moved: true };

/**
 * `updateInvitation`, with a version that moved answered as `moved` — the
 * caller reads the invitation again — and every other failure thrown as it
 * came. Written with `allSettled` rather than a `catch`: the core keeps no
 * `catch` around a store call (`outage.scan.spec.ts`).
 */
export async function writeUnderVersion(
	invitations: InvitationStore,
	current: InvitationRecord,
	patch: InvitationPatch,
): Promise<Written> {
	const [settled] = await Promise.allSettled([
		invitations.updateInvitation(current.id, current.version, patch),
	]);
	if (settled.status === 'fulfilled') {
		return { moved: false, record: settled.value };
	}
	if (
		settled.reason instanceof StoreConflict &&
		settled.reason.on === 'version'
	) {
		return { moved: true };
	}
	throw settled.reason;
}
