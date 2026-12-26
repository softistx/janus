import type { Id } from '@softistx/janus';
import type { OAuthAuthorizationDetail } from '../../server/authorization-details/types';
import type { OAuthClientId, OAuthGrantId } from './ids';

/**
 * The one object a grant acts in — a workspace, an account — as the
 * application names it: a `type` of 1 to 64 characters and an `id` of 1 to
 * 200. The same shape as an `@softistx/janus` key's `bound`.
 */
export interface OAuthBound {
	readonly type: string;
	readonly id: string;
}

/**
 * What a user allowed: one client, for one protected resource, with a set of
 * scopes. **One per user x client x resource.**
 */
export interface OAuthGrantRecord {
	readonly id: OAuthGrantId;
	readonly userId: Id;
	readonly clientId: OAuthClientId;
	readonly resource: string;
	/** A set: no duplicate, sorted. */
	readonly scopes: readonly string[];
	readonly createdAt: Date;
	/** When the scopes were last set by a consent. */
	readonly updatedAt: Date;
	/** `null` while the grant stands. */
	readonly revokedAt: Date | null;
	/**
	 * The object the user bound the grant to at consent; absent for a grant
	 * bound to none. Only a store with the `bound` capability
	 * (`listBoundGrants`) is handed one, and keeps it.
	 */
	readonly bound?: OAuthBound;
	/**
	 * The RFC 9396 authorization details the user allowed, replaced at each consent: `upsertGrant` sets them from the grant it is given, as it sets the scopes, and absent removes them, stored and answered verbatim (deep-copied). Absent means none, never `null` or `[]`.
	 */
	readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
}

/**
 * A grant as `findGrant` and `listUserGrants` answer it when asked to mark
 * what they cannot read (`markUnreadable`), and as `listClientGrants` and
 * `listBoundGrants` always do.
 */
export type OAuthGrantSummary = OAuthGrantRecord & {
	/**
	 * The stored authorization details cannot be read: `authorizationDetails`
	 * is absent, and must not be taken as "none". Never set on a healthy grant.
	 */
	readonly detailsUnreadable?: true;
};

/** How `findGrant` and `listUserGrants` answer a record that is partly unreadable. */
export interface OAuthGrantReadOptions {
	/**
	 * Answer a grant whose stored authorization details cannot be read,
	 * without them and with `detailsUnreadable: true`, rather than fail. The
	 * server asks only where it ends access or lists it, never where it uses
	 * or widens what the grant holds. A store may ignore it and fail, and one
	 * that cannot hold such a record has nothing to do.
	 */
	readonly markUnreadable?: boolean;
}

/** Where a paged listing starts and how many records it answers. */
export interface OAuthPageOptions {
	/** The `nextCursor` of the previous page; absent for the first page. Opaque: do not build one. */
	readonly cursor?: string | undefined;
	/** At most this many records, a positive integer; default 50, at most 500. */
	readonly limit?: number | undefined;
}

/** One page of a listing, in id order. */
export interface OAuthPage<T> {
	readonly items: readonly T[];
	/** Pass it as `cursor` for the next page; `null` after the last one. */
	readonly nextCursor: string | null;
}

/**
 * Which resources `revokeGrantsByResource` reaches: those equal to `equals`,
 * or all but that one (`differs`). Exactly one key.
 */
export type OAuthResourceSelector =
	| { readonly equals: string; readonly differs?: never }
	| { readonly differs: string; readonly equals?: never };

/** What `revokeGrantsByResource` revoked, or with `dryRun` would revoke: standing records only. */
export interface OAuthResourceRevocation {
	readonly grants: number;
	readonly accessTokens: number;
	readonly refreshTokens: number;
}
