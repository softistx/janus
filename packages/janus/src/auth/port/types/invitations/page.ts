import type { InvitationId, InvitationStatus } from './records';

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
	 * **Optional, additive.** `'asc'` (the default) pages ids from the smallest
	 * up; `'desc'` pages newest first, ids from the greatest down, and `after`
	 * is then every id strictly **smaller** than it.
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
