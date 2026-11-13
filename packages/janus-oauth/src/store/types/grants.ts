import type { Id } from '@softistx/janus';
import type { OAuthClientId, OAuthGrantId } from './ids';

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
