/** The pending invitation an address holds in a scope, lapsed or not. */

import { MAX_PAGE_SIZE } from '../../pagination/cursor-page';
import type { InvitationRecord, InvitationStore } from '../port/types';

/** The pending invitation of an address in a scope — lapsed or not — or `null`. */
export async function findPending(
	invitations: InvitationStore,
	scope: string,
	email: string,
): Promise<InvitationRecord | null> {
	if (invitations.findPendingInvitation !== undefined) {
		return invitations.findPendingInvitation(scope, email);
	}
	let after: string | null = null;
	do {
		const page = await invitations.listScopeInvitations(scope, {
			status: 'pending',
			first: MAX_PAGE_SIZE,
			after,
		});
		const found = page.items.find((record) => record.email === email);
		if (found !== undefined) return found;
		after = page.nextCursor;
	} while (after !== null);
	return null;
}
