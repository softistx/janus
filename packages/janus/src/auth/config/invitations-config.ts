/** The `invitations` block of `janus()`'s configuration. */

import type { Duration } from '../../time/duration';
import type { InvitationEventListener } from '../invitations/events';
import type { InvitationStore } from '../port/types';
import type { Invitation } from '../types/invitations';

/** What `beforeAccept` returns to refuse the acceptance. */
export interface InvitationRefusal {
	readonly refuse: true;
}

/** What invitations need: their store, what accepting one makes, and the limits. */
export interface InvitationsConfig {
	/** `createMemoryInvitations()`, or an adapter's. */
	readonly store: InvitationStore;
	/**
	 * The user type an accepted invitation makes or signs in. May be left out
	 * for an instance with one user type; required with several.
	 */
	readonly type?: string;
	/** How long a code is good for, from issue or resend. `'7d'` when absent. */
	readonly lifetime?: Duration;
	/**
	 * The pending invitations one scope may hold that have not lapsed, 1 to
	 * 10000. Absent, no limit: the application limits what it can see.
	 */
	readonly maxPending?: number;
	/**
	 * The fields of the user an invitation makes, read from the invitation
	 * (its address, name and role). Called when an invitation is accepted by
	 * somebody who has no account.
	 */
	readonly create: (
		invitation: Invitation,
	) => Record<string, unknown> | Promise<Record<string, unknown>>;
	/**
	 * Called when a code names a pending invitation, **before anything is
	 * written** — before the claim, the user, the proof of the e-mail and the
	 * password — and before `onAccepted`. `user` is who already holds the
	 * invitation's e-mail on the invited type, or `null`. Return
	 * `{ refuse: true }` to refuse: `accept` throws `INVITATION_REFUSED`, the
	 * invitation stays pending and can be accepted later. Return nothing to
	 * go on. If it throws, that failure is thrown as it is and nothing was
	 * written. It does not run for a code that names no pending invitation.
	 */
	readonly beforeAccept?: (accepting: {
		readonly invitation: Invitation;
		readonly user: { readonly id: string; readonly type: string } | null;
	}) => InvitationRefusal | undefined | Promise<InvitationRefusal | undefined>;
	/**
	 * Called once the invitee is a user, with the invitation and who they are —
	 * where the application adds them to the scope with the role. If it
	 * throws, the invitation is released and can be accepted again.
	 */
	readonly onAccepted: (accepted: {
		readonly invitation: Invitation;
		readonly user: { readonly id: string; readonly type: string };
	}) => void | Promise<void>;
	/**
	 * Called with every invitation event — `invitation.issued`,
	 * `invitation.resent`, `invitation.revoked`, `invitation.accepted` — once
	 * the write landed, and awaited. **Never carries the address or the
	 * code.** A listener that throws fails nothing: a `JANUS_EVENT_FAILED`
	 * warning names the event.
	 */
	readonly events?: InvitationEventListener;
}
