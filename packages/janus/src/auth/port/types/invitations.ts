/**
 * Invitations: an invitation's record, and the port a store implements for
 * them.
 *
 * **A port of its own, not a slot of `JanusStores`.** Invitations are opt-in
 * (`janus({ invitations })`), and a new required slot would break every
 * adapter that has not written it yet. It is not a `TokenKind` either: a
 * preview reads an invitation without spending it, a claim can be released,
 * and an organization lists its own. The rules every implementation keeps are
 * the store port's, in `./index`.
 */

import type { Id } from '../../../ids/id';
import type { CursorPage } from '../../../pagination/cursor-page';

/** An invitation's id: a UUIDv7 minted by the core. */
export type InvitationId = string;

/** Where an invitation stands. `accepted` and `revoked` are final, except a released claim. */
export type InvitationStatus = 'pending' | 'accepted' | 'revoked';

/**
 * An invitation, as a store holds it.
 *
 * **The code is never stored.** The core mints 32 random bytes, hands the
 * store `sha256(code)` as `codeHash`, and gives the plain code to the
 * application once, to put in the e-mail.
 */
export interface InvitationRecord {
	readonly id: InvitationId;
	/** The organization (or any grouping) the invitation is into. Opaque to the store. */
	readonly scope: string;
	/** The invited address, **already normalised by the core**; stored as given. */
	readonly email: string;
	/** The name the inviter gave the invitee. */
	readonly name: string;
	/** The role the invitee takes on accepting. Opaque to the store. */
	readonly role: string;
	/** The language of the invitation e-mail, or `null` for the instance's default. */
	readonly locale: string | null;
	/**
	 * An opaque reference to the application's own record (a person row, say),
	 * 1 to 100 characters, or `null`. **Fixed at insertion**: not patchable,
	 * kept by `resend` and `revoke`. Absent on a record stored before the field
	 * existed, which reads as `null`. An adapter indexes it with the scope
	 * ({@link InvitationPageRequest.ref}).
	 */
	readonly ref?: string | null;
	/**
	 * The user type the invitation is for (a key of `invitations.type`), or
	 * `null`. **Fixed at insertion**: not patchable, kept by `resend` and
	 * `revoke`. **A store keeps it as given, `null` included**: the core reads a
	 * record without one (stored before the field existed) as the first type
	 * listed, and refuses to issue when several types are configured and the
	 * store does not return what it was given.
	 */
	readonly type?: string | null;
	/**
	 * `sha256` of the code, hex. **Unique across the store**: the code is 32
	 * random bytes, so a collision is not a case to handle, and an adapter
	 * indexes the hash uniquely, which is also what makes
	 * {@link InvitationStore.findInvitationByCodeHash} answer one record.
	 */
	readonly codeHash: string;
	/** Who sent it, or `null` when the system did (`issue({ invitedBy: null })`). */
	readonly invitedBy: Id | null;
	readonly status: InvitationStatus;
	/**
	 * `0` at insertion, and one more on every accepted write. What
	 * {@link InvitationStore.updateInvitation}'s `ifVersion` is compared against.
	 */
	readonly version: number;
	readonly createdAt: Date;
	readonly updatedAt: Date;
	readonly expiresAt: Date;
	/** Who accepted it; `null` until then. */
	readonly acceptedBy: Id | null;
	readonly acceptedAt: Date | null;
	readonly revokedAt: Date | null;
	/**
	 * **Optional, additive.** Who revoked it (the application's own user id,
	 * opaque to the store), or `null`. Absent reads as `null`.
	 */
	readonly revokedBy?: string | null;
	/**
	 * **Optional, additive.** Who sent it again last, or `null`. Absent reads as `null`.
	 */
	readonly resentBy?: string | null;
}

/**
 * What one {@link InvitationStore.updateInvitation} changes. A field the
 * patch does not name is left as it is; one it names is replaced whole.
 * `updatedAt` is required and comes from the core's clock.
 *
 * `id`, `scope`, `email`, `invitedBy`, `version` and `createdAt` are not
 * patchable. A key present with the value `undefined` is absent.
 */
export interface InvitationPatch {
	readonly updatedAt: Date;
	readonly status?: InvitationStatus;
	readonly codeHash?: string;
	readonly expiresAt?: Date;
	readonly name?: string;
	readonly role?: string;
	readonly locale?: string | null;
	readonly acceptedBy?: Id | null;
	readonly acceptedAt?: Date | null;
	readonly revokedAt?: Date | null;
	readonly revokedBy?: string | null;
	readonly resentBy?: string | null;
}

/**
 * The lapsed filter: lapsed means `pending` with `expiresAt` at or before
 * `now` (the core's clock). `'exclude'` drops those and keeps every other
 * record; `'only'` keeps only those.
 */
export interface InvitationLapsedFilter {
	readonly mode: 'exclude' | 'only';
	readonly now: Date;
}

/** Which invitations of one scope a page lists, and how much of it to read. */
export interface InvitationPageRequest {
	/** `null` for every status. */
	readonly status: InvitationStatus | null;
	/** Page size, already bounded by the core, between 1 and `MAX_PAGE_SIZE`. */
	readonly first: number;
	/**
	 * The last id of the previous page, or `null` for the first. It need not
	 * name a stored invitation: the page is every id strictly greater than it.
	 */
	readonly after: InvitationId | null;
	/**
	 * **Optional, additive.** Only the invitations whose `role` is this one;
	 * absent or `null` for every role.
	 */
	readonly role?: string | null;
	/**
	 * **Optional, additive.** Only the invitations whose `ref` is this one;
	 * absent or `null` for every ref.
	 */
	readonly ref?: string | null;
	/**
	 * **Optional, additive.** `'desc'` pages newest first, and `after` is then
	 * every id strictly **smaller** than it. Absent is `'asc'`.
	 */
	readonly order?: 'asc' | 'desc';
	/** **Optional, additive.** The lapsed filter; absent or `null` for none. */
	readonly lapsed?: InvitationLapsedFilter | null;
}

/** What {@link InvitationStore.countScopeInvitations} counts: the filters of a page, without paging. */
export interface InvitationFilter {
	/** `null` for every status. */
	readonly status: InvitationStatus | null;
	/** `null` for every role. */
	readonly role: string | null;
	/** `null` for every ref. */
	readonly ref: string | null;
	/** **Optional, additive.** As {@link InvitationPageRequest.lapsed}. */
	readonly lapsed?: InvitationLapsedFilter | null;
}

/**
 * Invitations. Every method is atomic on its own, and `null`, `false` and `0`
 * are answers: only a failure throws (`StoreFailure`).
 *
 * **Expiry is the core's decision, not the store's.** A read answers a present
 * record **verbatim**, lapsed or not, and must never answer a record it has
 * *changed*.
 */
export interface InvitationStore {
	/**
	 * Stores a new invitation. **Idempotent by id**: when an invitation with
	 * this id exists, it writes nothing and answers `true`, so a retry is safe.
	 *
	 * Answers `false`, writing nothing, when the record is `pending` and
	 * another pending invitation already holds the same `scope` and `email`:
	 * **one pending invitation per scope and address**, a constraint (a
	 * partial unique index), never a read followed by a write.
	 */
	insertInvitation(record: InvitationRecord): Promise<boolean>;

	/** The invitation with this id, verbatim, or `null`. */
	findInvitation(id: InvitationId): Promise<InvitationRecord | null>;

	/** The invitation whose `codeHash` is this one, whatever its status, or `null`. */
	findInvitationByCodeHash(codeHash: string): Promise<InvitationRecord | null>;

	/**
	 * One scope's invitations, optionally of one status, in id order (creation
	 * order, or newest first when `page.order` is `'desc'`), optionally of one
	 * role or ref. `nextCursor` is the last id of the page, or `null` on the
	 * last page. A scope without invitations has an empty page, never `null`.
	 */
	listScopeInvitations(
		scope: string,
		page: InvitationPageRequest,
	): Promise<CursorPage<InvitationRecord>>;

	/**
	 * **Optional capability.** How many invitations of this scope match the
	 * filter, whatever the page: `pending` means the stored status, lapsed or
	 * not, as in a listing. `0` is an answer. A store without it is counted by
	 * paging through {@link InvitationStore.listScopeInvitations}.
	 */
	countScopeInvitations?(
		scope: string,
		filter: InvitationFilter,
	): Promise<number>;

	/**
	 * How many invitations of this scope are `pending` and not lapsed
	 * (`expiresAt` strictly after `now`). `0` is an answer.
	 */
	countPendingInvitations(scope: string, now: Date): Promise<number>;

	/**
	 * Applies a patch **only if the stored version is exactly `ifVersion`**,
	 * and answers the record as written, with `version` one higher. This is
	 * how a claim is made: of concurrent claims on one version, exactly one
	 * wins.
	 *
	 * Answers `null`, writing nothing, when no invitation has this id.
	 * Throws, writing nothing, `StoreConflict('version', …)` when the version
	 * moved, and `StoreConflict('pending', …)` (code `INVITATION_PENDING`) when the patch sets `status` back
	 * to `pending` while another pending invitation holds the same scope and
	 * address.
	 */
	updateInvitation(
		id: InvitationId,
		ifVersion: number,
		patch: InvitationPatch,
	): Promise<InvitationRecord | null>;

	/**
	 * Deletes every invitation of one scope, whatever its status, and answers
	 * how many. `0` is an answer. What deleting an organization calls.
	 */
	deleteScopeInvitations(scope: string): Promise<number>;

	/**
	 * **Optional capability.** Deletes every invitation whose `expiresAt` is at
	 * or before `before`, and answers how many. A store with its own expiry
	 * does not implement it.
	 */
	deleteExpiredInvitations?(before: Date): Promise<number>;
}
