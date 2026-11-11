/** The user who holds an invitation's address, found or made, shared by the invitees of both kinds of user type. */

import { StoreConflict } from '../../errors/janus-error';
import type { AnyUser } from '../context';
import type { Invitation } from '../types';
import type { AnyTypeApi } from '../users/any-type-api';
import { invalidCode } from './claim';

export type Create = (
	invitation: Invitation,
) => Record<string, unknown> | Promise<Record<string, unknown>>;

/** The invitee, and whether accepting proved their e-mail now (`false`: they are left as they are and sign in themselves). */
export interface Invitee {
	readonly user: AnyUser;
	readonly proved: boolean;
}

/**
 * The user who holds the invitation's address, made by `make` when nobody
 * does. A second login already taken by the new user, or an inactive account,
 * is as unknown as a spent code.
 */
export async function findInvitee(
	typed: AnyTypeApi,
	invitation: Invitation,
	make: () => Promise<Record<string, unknown>>,
	where: string,
): Promise<{ readonly user: AnyUser; readonly created: boolean }> {
	// `allSettled`, not a `catch`: the core keeps no `catch` around a store call (`outage.scan.spec.ts`).
	const [found] = await Promise.allSettled([
		typed.findOrCreate(invitation.email, make),
	]);
	if (found.status === 'rejected') {
		// Another of the new user's logins is taken: nothing tells that from a spent code.
		if (found.reason instanceof StoreConflict && found.reason.on === 'login') {
			throw invalidCode(where);
		}
		throw found.reason;
	}
	if (!found.value.user.active) {
		// Nothing tells an inactive account from a spent code.
		throw invalidCode(where);
	}
	return found.value;
}
