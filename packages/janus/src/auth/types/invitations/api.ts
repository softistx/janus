/**
 * The `invitations` surface `janus({ invitations })` adds.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { CursorPage } from '../../../pagination/cursor-page';
import type { InvitationStatus } from '../../port/types';
import type { SignInOptions } from '../sign-in';
import type { UserRef } from '../user';
import type {
	HistoryRecord,
	ImportHistoryOptions,
	ImportHistoryReport,
} from './history';
import type {
	AcceptedInvitation,
	Invitation,
	InvitationAcceptedAs,
	InvitationPreview,
	IssuedInvitation,
} from './invitation';
import type { IssueType } from './issue-type';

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
				/**
				 * Who invites: a user or a user id, or `null` when **the system**
				 * does (a first administrator created from a script, with no user
				 * yet to be the inviter). Required, so a forgotten inviter is a
				 * type error and an `INVITATION_INVALID` (`field: 'invitedBy'`), never
				 * a silent system issue. Stored and answered as `invitedBy: null`.
				 */
				readonly invitedBy: UserRef | null;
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
		 * status; `lapsed: 'exclude'` leaves lapsed invitations out (pending,
		 * `expiresAt` at or before now) and keeps every other record,
		 * `'only'` keeps only the lapsed ones, absent keeps all (the cursor is
		 * bound to it); `limit` is 20 when absent, at most 100. `after` is the
		 * `nextCursor` of the previous page, in the same order.
		 */
		list(
			scope: string,
			page?: {
				readonly status?: InvitationStatus;
				readonly role?: string;
				readonly ref?: string;
				readonly lapsed?: 'exclude' | 'only';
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
		 * a lapsed invitation still counts unless `lapsed` is `'exclude'`
		 * (or `'only'` counts nothing else), as in `list`.
		 */
		count(
			scope: string,
			filter?: {
				readonly status?: InvitationStatus;
				readonly role?: string;
				readonly ref?: string;
				readonly lapsed?: 'exclude' | 'only';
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
		 * Copies the invitations of the application's old system into the
		 * store, as history: accepted, revoked, or pending and lapsed. **No
		 * event, no mail, no code**: an imported record has no code that could
		 * ever match (its hash is unusable), so it cannot be previewed or
		 * accepted, and only `list`, `get` and `count` see it.
		 *
		 * **Idempotent by (`scope`, `key`)**: the id is derived from them, so a
		 * record already imported is reported `present` and left alone, and a
		 * re-run is safe. Run it with `{ dryRun: true }` first. **Concurrent runs
		 * of the same records may both report `inserted`**: one write wins, and
		 * the other finds it taken. A live pending record is refused
		 * (`live-pending`: issue it), and so is a pending one whose scope and
		 * address already hold a pending invitation (`pending-held`).
		 *
		 * A bad record is reported `refused`, never thrown, and the others go
		 * on. A `TypeError` for a call that is not an array of at most 1000
		 * records, bad options, or an instance with no `invitations`; a store
		 * outage throws, with what was written before it kept.
		 */
		importHistory(
			records: readonly HistoryRecord<Type>[],
			options?: ImportHistoryOptions,
		): Promise<ImportHistoryReport>;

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

		/**
		 * Accepts the invitation a code names **for a user who is already signed
		 * in**: they join, with no password asked and no session opened or
		 * changed. `user` is that user or their id — **take it from the request's
		 * session, never from its body**.
		 *
		 * Claims the invitation under its version, records `user` as its
		 * acceptor, then calls `invitations.onAccepted`: the application's join.
		 * Of concurrent calls, `accept` included, exactly one wins and the others
		 * get `INVITATION_INVALID`, as does a code a `resend` replaced meanwhile.
		 * **If `onAccepted` throws, the claim is released** and its error
		 * surfaces; only that claim is released, and once it returned the
		 * invitation stays accepted. `invitations.create` never runs, and nothing
		 * of the user changes.
		 *
		 * `INVITATION_INVALID` (400) for any code that names no pending,
		 * unlapsed invitation, as `preview` (with its `reason`), and for a
		 * deactivated user. `INVITATION_REFUSED` (403), with nothing written,
		 * when the user of the invitation's type who holds the invited address
		 * is not `user`, when that address is not verified, or when
		 * `invitations.beforeAccept` answers `false`. Throttle it: the library
		 * does not.
		 */
		acceptAs(input: {
			readonly code: string;
			readonly user: UserRef;
		}): Promise<InvitationAcceptedAs>;
	};
}
