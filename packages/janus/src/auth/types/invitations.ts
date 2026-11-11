/**
 * Invitations as application code sees them, and the `invitations` surface
 * `janus({ invitations })` adds.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { CursorPage } from '../../pagination/cursor-page';
import type { InvitationRecord, InvitationStatus } from '../port/types';
import type { SecondFactorRequired, SignedIn, SignInOptions } from './sign-in';
import type { User, UserRef } from './user';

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

/** Whether `T` is a union of several members (`never` and `string` are not). */
type IsUnion<T, U = T> = [T] extends [never]
	? false
	: T extends unknown
		? [U] extends [T]
			? false
			: true
		: never;

/** `issue`'s `type`: the user types listed, **required** when there are several. */
type IssueType<Type extends string> = [IsUnion<Type>] extends [true]
	? { readonly type: Type }
	: { readonly type?: Type };

/**
 * The `invitations` of an instance configured with `janus({ invitations })`.
 * `Type` is the user types `invitations.type` lists, which `issue({ type })`
 * takes by name.
 */
export interface InvitationsApi<Type extends string = string> {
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
		 *
		 * **`type`** is the user type the invitee becomes, one of
		 * `invitations.type`: checked at compile time (required with several
		 * types, optional with one), fixed at issue (`resend` and `revoke` keep
		 * it). A wrong one at run time is `INVITATION_INVALID` (`field: 'type'`).
		 */
		issue(
			input: {
				readonly scope: string;
				readonly email: string;
				readonly name: string;
				readonly role: string;
				readonly locale?: string | null;
				readonly invitedBy: UserRef;
				/**
				 * An opaque reference to the application's own record the invitation
				 * is for (1 to 100 characters), answered back on the invitation and
				 * usable as a `list` and `count` filter. Janus never reads it.
				 */
				readonly ref?: string | null;
			} & IssueType<Type>,
		): Promise<IssuedInvitation>;

		/**
		 * A new code and a new lifetime for a pending invitation — lapsed or not;
		 * the old code stops working. `NOT_FOUND` for no such invitation **in
		 * this scope** (an id of another scope is as unknown),
		 * `INVITATION_NOT_PENDING` (409) when it is accepted or revoked.
		 */
		resend(input: {
			readonly id: string;
			readonly scope: string;
			/**
			 * The user id of whoever resends, kept as `resentBy` and carried by
			 * the `invitation.resent` event. The last resend wins; one that names
			 * nobody resets it to `null`.
			 */
			readonly by?: string;
		}): Promise<IssuedInvitation>;

		/**
		 * Takes a pending invitation back — lapsed or not — and answers it as
		 * revoked. `NOT_FOUND` as `resend`, `INVITATION_NOT_PENDING` (409) when
		 * it is accepted or already revoked.
		 */
		revoke(input: {
			readonly id: string;
			readonly scope: string;
			/** The user id of whoever revokes, kept as `revokedBy` and carried by the `invitation.revoked` event. */
			readonly by?: string;
		}): Promise<Invitation>;

		/**
		 * One scope's invitations, oldest first (`order: 'desc'` for newest
		 * first), of one status, role and ref, or all. `page.status` is a
		 * status; `limit` is 20 when absent, at most 100. `after` is the
		 * `nextCursor` of the previous page, in the same order.
		 */
		list(
			scope: string,
			page?: {
				readonly status?: InvitationStatus;
				readonly role?: string;
				readonly ref?: string;
				readonly order?: 'asc' | 'desc';
				readonly limit?: number;
				readonly after?: string | null;
			},
		): Promise<CursorPage<Invitation>>;

		/**
		 * The invitation `id` names in `scope`, or `null` when there is none
		 * there: an unknown or malformed id, or an id of another scope (a
		 * request-supplied id must not tell what exists elsewhere). One store
		 * read, whatever the scope holds. A store outage throws, it is never
		 * `null`. Lapsed pending invitations answer `pending`, as `list` does.
		 */
		get(input: {
			readonly id: string;
			readonly scope: string;
		}): Promise<Invitation | null>;

		/**
		 * How many invitations of a scope match, with the filters of `list`
		 * and none of its paging. `status: 'pending'` is the stored status:
		 * a lapsed invitation still counts, as it is still listed.
		 */
		count(
			scope: string,
			filter?: {
				readonly status?: InvitationStatus;
				readonly role?: string;
				readonly ref?: string;
			},
		): Promise<number>;

		/**
		 * The invitation a code names, narrowed to an {@link InvitationPreview}
		 * (it is unauthenticated), **without spending it** — for the page
		 * the invitee lands on. `INVITATION_INVALID` (400) for any code that
		 * names no pending, unlapsed invitation: unknown, malformed, accepted,
		 * revoked or lapsed, with nothing to tell them apart. Throttle it:
		 * the library does not.
		 */
		preview(code: string): Promise<InvitationPreview>;

		/**
		 * Accepts the invitation a code names, for the person who followed the
		 * link: **the code is the proof of their inbox**, so no other proof is
		 * asked. Claims the invitation first, under its version — of two
		 * concurrent accepts exactly one wins, the other gets
		 * `INVITATION_INVALID` — then:
		 *
		 * - nobody holds the address: the user `invitations.create` describes is
		 *   created, their e-mail proved and `password` set;
		 * - a user holds it with an e-mail never proved: `verifyEmail.proveFirst`
		 *   runs (**their password, second factor and avatar are dropped, every session
		 *   revoked**) and `password` is set;
		 * - a user holds it with a proved e-mail: nothing of theirs changes, the
		 *   `password` is ignored and nobody is signed in (`status: 'signIn'`).
		 *
		 * For a user type **with no password** the same three cases hold with
		 * no password to set (and one given is ignored): the new or newly proved
		 * user is signed in, a proved one gets `signIn` — they come back with
		 * the link or code they already use.
		 *
		 * Before all of it, `invitations.beforeAccept` — when configured — may
		 * refuse: `INVITATION_REFUSED` (403), with nothing written.
		 *
		 * Then `onAccepted` is called, and a new or newly proved user is signed
		 * in as `signInProven` does — `device` as for any sign-in — a session, or
		 * a second-factor challenge. **If anything fails before `onAccepted`
		 * returns, the claim is released** and the invitation can be accepted
		 * again; once it returned, the invitation stays accepted. The password is
		 * checked against the type's policy before any user is made
		 * (`PASSWORD_TOO_SHORT`). A retry after a failed `onAccepted` finds the user
		 * the first try made, already proved, and answers `signIn`.
		 *
		 * `INVITATION_INVALID` (400) for any code that names no pending,
		 * unlapsed invitation, as `preview`; `PASSWORD_REQUIRED` (400) when a
		 * password is needed and absent, with nothing written;
		 * `PASSWORD_TOO_SHORT` and `USER_INVALID` as `create`; `USER_INACTIVE`
		 * for a deactivated user. Throttle it: the library does not.
		 */
		accept(input: {
			readonly code: string;
			readonly password?: string;
			readonly device?: SignInOptions['device'];
		}): Promise<AcceptedInvitation>;
	};
}
