/**
 * Invitations as application code sees them: the invitation, its preview, what `issue` and `accept` answer.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { InvitationRecord } from '../../port/types';
import type { SecondFactorRequired, SignedIn } from '../sign-in';
import type { User } from '../user';

/**
 * An invitation, as application code sees it: everything but the hash of its
 * code and its version. **The code is never here**: `issue` and `resend`
 * answer it once.
 *
 * A `pending` invitation whose `expiresAt` has passed is lapsed: it cannot be
 * previewed or accepted, and `resend` gives it a new code.
 */
export type Invitation = Omit<
	InvitationRecord,
	'codeHash' | 'version' | 'ref' | 'type' | 'revokedBy' | 'resentBy'
> & {
	/**
	 * The user type the invitation is for: one of `invitations.type`. An
	 * invitation stored before the field existed reads as the first type
	 * listed. It may name a type that is no longer configured (still listed,
	 * no longer previewed or accepted).
	 */
	readonly type: string;
	/** The opaque reference `issue` was given (the application's own record), or `null`. */
	readonly ref: string | null;
	/** Who revoked it (the `by` of `revoke`), or `null` when not revoked or no one was named. */
	readonly revokedBy: string | null;
	/** Who sent it again last (the `by` of `resend`), or `null` when never resent or no one was named. */
	readonly resentBy: string | null;
};

/**
 * What `preview` answers to whoever holds a code, who may be anybody:
 * the invitation's content, and nothing about who sent it or how it stands.
 */
export type InvitationPreview = Pick<
	Invitation,
	'id' | 'scope' | 'email' | 'name' | 'role' | 'locale' | 'expiresAt' | 'type'
> & {
	/**
	 * Whether the page should ask for a password: `false` for a user type with
	 * no password, and for somebody who already has an account with a proved
	 * e-mail and a password (they sign in with it). `accept` refuses without one only for a new invitee or an e-mail
	 * never proved; a proved account with no password may omit it (it is signed
	 * in as `signIn`), and gets the one given if there is one.
	 */
	readonly needsPassword: boolean;
};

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

/**
 * What `accept` answers: the invitation, now accepted, and how the invitee
 * stands — switch on `status`:
 *
 * - `signedIn` — a session was opened (a new user, or an account whose
 *   e-mail was never proved); put `token` in a cookie;
 * - `secondFactor` — a second factor is still to prove, as for any sign-in;
 * - `signIn` — the address already belongs to a proved user, who is **not**
 *   signed in: an invitation proves the inbox, not who holds the account.
 *   Send them to the sign-in page, where they use what they already have.
 */
export type AcceptedInvitation =
	| (SignedIn<User<string, Record<string, unknown>>> & {
			readonly invitation: Invitation;
	  })
	| (SecondFactorRequired & { readonly invitation: Invitation })
	| {
			readonly status: 'signIn';
			readonly user: User<string, Record<string, unknown>>;
			readonly invitation: Invitation;
	  };

/**
 * What `acceptAs` answers: the invitation, now accepted, and the user who
 * accepted it. No session is opened: they already have theirs.
 */
export interface InvitationAcceptedAs {
	readonly invitation: Invitation;
	readonly user: User<string, Record<string, unknown>>;
}
