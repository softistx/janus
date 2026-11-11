import type { CursorPage } from '../../../../pagination/cursor-page';
import type { InvitationFilter, InvitationPageRequest } from './page';
import type {
	InvitationId,
	InvitationPatch,
	InvitationRecord,
} from './records';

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
	 * role or ref, and optionally without (or only) the lapsed ones: the store
	 * must honour `page.lapsed` (`pending` with `expiresAt <= now`). `nextCursor` is the last id of the page, or `null` on the
	 * last page. A scope without invitations has an empty page, never `null`.
	 */
	listScopeInvitations(
		scope: string,
		page: InvitationPageRequest,
	): Promise<CursorPage<InvitationRecord>>;

	/**
	 * **Optional capability.** How many invitations of this scope match the
	 * filter, whatever the page: `pending` means the stored status, lapsed or
	 * not, as in a listing. The store must honour `filter.lapsed` (`pending`
	 * with `expiresAt <= now`) as the listing does. `0` is an answer. A store without it is counted by
	 * paging through {@link InvitationStore.listScopeInvitations}.
	 */
	countScopeInvitations?(
		scope: string,
		filter: InvitationFilter,
	): Promise<number>;

	/**
	 * **Optional, additive.** The `pending` invitation this address holds in
	 * this scope, verbatim, lapsed or not, or `null`: at most one exists (one
	 * pending invitation per scope and address). The address is compared as
	 * stored, exactly. A store without it is searched by paging through
	 * {@link InvitationStore.listScopeInvitations} with `status: 'pending'`,
	 * which reads every pending invitation of the scope.
	 */
	findPendingInvitation?(
		scope: string,
		email: string,
	): Promise<InvitationRecord | null>;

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
