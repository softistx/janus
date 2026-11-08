/**
 * Invitations as application code sees them, and the `invitations` surface
 * `janus({ invitations })` adds.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { CursorPage } from '../../pagination/cursor-page';
import type { InvitationRecord, InvitationStatus } from '../port/types';
import type { UserRef } from './user';

/**
 * An invitation, as application code sees it: everything but the hash of its
 * code and its version. **The code is never here**: `issue` and `resend`
 * answer it once.
 *
 * A `pending` invitation whose `expiresAt` has passed is lapsed: it cannot be
 * previewed or accepted, and `resend` gives it a new code.
 */
export type Invitation = Omit<InvitationRecord, 'codeHash' | 'version'>;

/**
 * What `preview` answers to whoever holds a code, who may be anybody:
 * the invitation's content, and nothing about who sent it or how it stands.
 */
export type InvitationPreview = Pick<
	Invitation,
	'id' | 'scope' | 'email' | 'name' | 'role' | 'locale' | 'expiresAt'
>;

/** An invitation just issued or sent again, and the only time its code is available. */
export interface IssuedInvitation {
	readonly invitation: Invitation;
	/**
	 * 32 random bytes, base64url. **Put it in the invitation e-mail's link
	 * and keep it nowhere**: only its hash is stored, so a lost code is a
	 * `resend`.
	 */
	readonly code: string;
}

/** The `invitations` of an instance configured with `janus({ invitations })`. */
export interface InvitationsApi {
	readonly invitations: {
		/**
		 * Invites `email` into `scope` with `role`, and answers the code once.
		 * **Authorising the inviter is the application's**: check they may
		 * invite into this scope before calling.
		 *
		 * One pending invitation per scope and address: **issuing again for an
		 * address that has one revokes it** (lapsed or not) and makes a new one,
		 * with a new id and code. `INVITATION_INVALID` (400, `field`) for an
		 * input that cannot be kept; `INVITATION_LIMIT` (409, `maxActive`) when
		 * the scope holds `maxPending` invitations that have not lapsed and none
		 * is this address's own. **A refused issue that replaced a pending
		 * invitation leaves the old one revoked** (a race over the limit; the
		 * limit is otherwise checked before anything is written).
		 */
		issue(input: {
			readonly scope: string;
			readonly email: string;
			readonly name: string;
			readonly role: string;
			readonly locale?: string | null;
			readonly invitedBy: UserRef;
		}): Promise<IssuedInvitation>;

		/**
		 * A new code and a new lifetime for a pending invitation — lapsed or not;
		 * the old code stops working. `NOT_FOUND` for no such invitation **in
		 * this scope** (an id of another scope is as unknown),
		 * `INVITATION_NOT_PENDING` (409) when it is accepted or revoked.
		 */
		resend(input: {
			readonly id: string;
			readonly scope: string;
		}): Promise<IssuedInvitation>;

		/**
		 * Takes a pending invitation back — lapsed or not — and answers it as
		 * revoked. `NOT_FOUND` as `resend`, `INVITATION_NOT_PENDING` (409) when
		 * it is accepted or already revoked.
		 */
		revoke(input: {
			readonly id: string;
			readonly scope: string;
		}): Promise<Invitation>;

		/**
		 * One scope's invitations, oldest first, of one status or all.
		 * `page.status` is a status; `limit` is 20 when absent, at most 100.
		 */
		list(
			scope: string,
			page?: {
				readonly status?: InvitationStatus;
				readonly limit?: number;
				readonly after?: string | null;
			},
		): Promise<CursorPage<Invitation>>;

		/**
		 * The invitation a code names, narrowed to an {@link InvitationPreview}
		 * (it is unauthenticated), **without spending it** — for the page
		 * the invitee lands on. `INVITATION_INVALID` (400) for any code that
		 * names no pending, unlapsed invitation: unknown, malformed, accepted,
		 * revoked or lapsed, with nothing to tell them apart. Throttle it:
		 * the library does not.
		 */
		preview(code: string): Promise<InvitationPreview>;
	};
}
