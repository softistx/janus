/**
 * API keys: a key's record, and the port a store implements for them.
 *
 * **A port of its own, not a slot of `JanusStores`.** API keys are opt-in
 * (`janus({ apiKeys })`), and a new required slot would break every adapter
 * that has not written it yet. An application that configures keys hands the
 * store to that block; one that does not never needs it. The rules every
 * implementation keeps are the store port's, in `./index`.
 */

import type { Id } from '../../../ids/id';
import type { CursorPage } from '../../../pagination/cursor-page';

/** A key's id: a UUIDv7 minted by the core, as a user's is. */
export type ApiKeyId = string;

/**
 * The one object a key is bound to: a workspace, an account, a project… The
 * core never reads what it names; the application decides what a key bound
 * to it may reach.
 */
export interface ApiKeyBound {
	/** What kind of object: `workspace`, `account`… 1 to 64 characters. */
	readonly type: string;
	/** Which one, as the application names it. 1 to 200 characters. */
	readonly id: string;
}

/**
 * An API key, as a store holds it.
 *
 * **The secret is never stored.** The core mints 32 random bytes, hands the
 * store `sha256(secret)` as `secretHash`, and gives the plain token to the
 * application once. A dump of the store cannot be replayed.
 */
export interface ApiKeyRecord {
	readonly id: ApiKeyId;
	/**
	 * The user who holds the key; `null` for a **service key**, which belongs
	 * to its `bound` object and outlives whoever created it. A store with the
	 * `bound` capability stores both, and every method that reads by user
	 * (`listUserApiKeys`, `revokeUserApiKeys`, `deleteUserApiKeys`) leaves a
	 * `null` one alone.
	 */
	readonly userId: Id | null;
	/** A label the owner chose, to tell their keys apart. */
	readonly name: string;
	/** `sha256` of the secret, hex. */
	readonly secretHash: string;
	readonly createdAt: Date;
	/**
	 * When the key lapses; `null` for a service key created with the `'never'`
	 * lifetime, which stands until revoked. Every other key expires. A store
	 * with the `bound` capability stores `null` and never lists it as expiring
	 * or deletes it as expired.
	 */
	readonly expiresAt: Date | null;
	/** When the key last authenticated a request, within the throttle; `null` if never. */
	readonly lastUsedAt: Date | null;
	/** `null` while the key stands. */
	readonly revokedAt: Date | null;
	/**
	 * What the key may do, as the application names it (`mcp:read`…); absent
	 * for a key that may do whatever its user may. Only a store with the
	 * `bound` capability is handed one. A service key always has them.
	 */
	readonly scopes?: readonly string[];
	/**
	 * The object the key acts in, and only in; absent for a key that is bound
	 * to nothing. Only a store with the `bound` capability is handed one.
	 */
	readonly bound?: ApiKeyBound;
	/**
	 * Free-form JSON the application attached to a service key (`domains`…),
	 * answered verbatim as `apiKey.details`; absent for a key without any. Only a
	 * store with the `bound` capability is handed one.
	 */
	readonly details?: Readonly<Record<string, unknown>>;
	/** When the expiry notice was recorded; absent until it is. */
	readonly expiryNotifiedAt?: Date;
	/**
	 * The key that replaced this one in a rotation; absent for a key that has
	 * not been replaced. Only a store with the `update` capability is handed
	 * one, and it needs `bound`. A replaced key keeps authenticating until it
	 * lapses or is revoked, but it is no longer updatable.
	 */
	readonly replacedBy?: ApiKeyId;
}

/** Which keys of one user a page lists, and how much of it to read. */
export interface ApiKeyPageRequest {
	/**
	 * Page size, already bounded by the core, between 1 and `MAX_PAGE_SIZE`.
	 */
	readonly first: number;
	/**
	 * The last id of the previous page, or `null` for the first. It need not
	 * name a stored key: the page is every id strictly greater than it.
	 */
	readonly after: ApiKeyId | null;
}

/** Which keys the expiry sweep lists, and how much of it to read. */
export interface ApiKeyExpiringRequest extends ApiKeyPageRequest {
	/** Only keys whose `expiresAt` is strictly after it: a lapsed key is no notice's business. */
	readonly now: Date;
	/** Only keys whose `expiresAt` is at or before it. */
	readonly before: Date;
}

/**
 * The methods every API key store has. Every method is atomic on its own, and
 * `null`, `false` and `0` are answers: only a failure throws (`StoreFailure`).
 *
 * **Expiry is the core's decision, not the store's.** A read answers a present
 * record **verbatim**, lapsed or revoked, and may answer `null` once a store's
 * own expiry has dropped it. It must never answer a record it has *changed*.
 */
export interface ApiKeyStoreBase {
	/**
	 * Stores a new key. Idempotent under retry: when a key with this id
	 * exists, it writes nothing.
	 */
	insertApiKey(record: ApiKeyRecord): Promise<void>;

	/** The key with this id, verbatim, or `null`. */
	findApiKey(id: ApiKeyId): Promise<ApiKeyRecord | null>;

	/**
	 * One user's keys — standing, revoked or lapsed — in id order, which is
	 * creation order. `nextCursor` is the last id of the page, or `null` on the
	 * last page. A user without keys has an empty page, never `null`.
	 */
	listUserApiKeys(
		userId: Id,
		page: ApiKeyPageRequest,
	): Promise<CursorPage<ApiKeyRecord>>;

	/**
	 * Moves `lastUsedAt` to `at` — **a conditional write**, so a busy key does
	 * not cost a write per request. It writes only while the key exists, is
	 * not revoked, and has never been used or was last used strictly before
	 * `staleBefore`.
	 *
	 * Answers `true` when this call wrote and `false` when it did not (no such
	 * key, revoked, or used recently enough). Of concurrent calls on a stale
	 * key, exactly one answers `true`.
	 */
	touchApiKey(id: ApiKeyId, at: Date, staleBefore: Date): Promise<boolean>;

	/**
	 * Revokes one key. `true` when the key exists — revoked by this call or
	 * already — and `false` when there is none. A key already revoked keeps its
	 * first `revokedAt`.
	 */
	revokeApiKey(id: ApiKeyId, at: Date): Promise<boolean>;

	/**
	 * Revokes every standing key of one user and answers how many this call
	 * revoked; `0` is an answer, not a failure.
	 */
	revokeUserApiKeys(userId: Id, at: Date): Promise<number>;

	/**
	 * Deletes every key of one user — standing, revoked or lapsed — and answers
	 * how many. `0` is an answer, not a failure. What deleting a user calls.
	 */
	deleteUserApiKeys(userId: Id): Promise<number>;

	/**
	 * **Optional capability.** Deletes every key whose `expiresAt` is at or
	 * before `before`, and answers how many. A store with its own expiry — a
	 * TTL index — does not implement it.
	 */
	deleteExpiredApiKeys?(before: Date): Promise<number>;
}

/**
 * The optional capability `bound`: both methods, or neither. A store that has
 * them also stores `scopes` and `bound` as given, and answers them verbatim,
 * and stores a **service key**: a record whose `userId` is `null` and whose
 * `expiresAt` may be `null` (see {@link ApiKeyRecord}).
 */
export interface ApiKeyBoundMethods {
	/**
	 * **Optional capability `bound`**, with `revokeBoundApiKeys`: a store that
	 * has them also stores `scopes` and `bound` as given, and answers them
	 * verbatim. A store without them is never handed either field.
	 *
	 * Every key bound to `bound` — same `type` and `id`, standing, revoked or
	 * lapsed, whoever holds it — in id order, paged as `listUserApiKeys` is.
	 */
	listBoundApiKeys(
		bound: ApiKeyBound,
		page: ApiKeyPageRequest,
	): Promise<CursorPage<ApiKeyRecord>>;

	/**
	 * **Optional capability `bound`.** Revokes every standing key of one user
	 * bound to `bound`, and answers how many this call revoked; `0` is an
	 * answer. The user's other keys stand.
	 */
	revokeBoundApiKeys(userId: Id, bound: ApiKeyBound, at: Date): Promise<number>;
}

/**
 * The optional capability `userBound`: one method, on top of `bound` (a store
 * with it must also have `listBoundApiKeys` and `revokeBoundApiKeys`). A store
 * without it still serves `apiKeys.list(user, { bound })`: the core reads the
 * user's keys and filters them.
 */
export interface ApiKeyUserBoundMethods {
	/**
	 * **Optional capability `userBound`**, needs `bound`: one user's keys bound
	 * to `bound` — same `type` and `id` — or, for `null`, the user's unbound
	 * keys. Standing, revoked or lapsed, in id order, paged as
	 * `listUserApiKeys` is.
	 */
	listUserBoundApiKeys(
		userId: Id,
		bound: ApiKeyBound | null,
		page: ApiKeyPageRequest,
	): Promise<CursorPage<ApiKeyRecord>>;
}

/**
 * What an update may change on a key. Anything absent stays as it is; the
 * secret, the holder, the bound object and the timestamps the core owns
 * (`createdAt`, `lastUsedAt`, `revokedAt`, `expiryNotifiedAt`) are not
 * patchable.
 */
export interface ApiKeyUpdate {
	readonly name?: string;
	readonly scopes?: readonly string[];
	/** The new details; `null` removes them. */
	readonly details?: Readonly<Record<string, unknown>> | null;
	/** The new expiry; `null` for a key that stands until revoked. */
	readonly expiresAt?: Date | null;
	/** Marks the key as replaced by this one. */
	readonly replacedBy?: ApiKeyId;
}

/**
 * The optional capability `update`: one method, on top of `bound` (a store
 * with it must also have `listBoundApiKeys` and `revokeBoundApiKeys`).
 */
export interface ApiKeyUpdateMethods {
	/**
	 * **Optional capability `update`**, needs `bound`. Changes the fields of
	 * `patch` on one key — **a conditional write**: it writes only while the
	 * key exists, is not revoked and has no `replacedBy`.
	 *
	 * Answers the record as written, or `null` when it did not write (no such
	 * key, revoked, or already replaced), leaving the key untouched. It never
	 * touches `secretHash`, `userId`, `bound`, `createdAt`, `lastUsedAt`,
	 * `revokedAt` or `expiryNotifiedAt`. Of concurrent calls setting
	 * `replacedBy` on one key, exactly one answers a record.
	 * `revokeApiKey` and `touchApiKey` still write on a replaced key.
	 */
	updateApiKey(id: ApiKeyId, patch: ApiKeyUpdate): Promise<ApiKeyRecord | null>;
}

/** The optional capability `expiryNotice`: both methods, or neither. */
export interface ApiKeyExpiryNoticeMethods {
	/**
	 * **Optional capability `expiryNotice`**, with `markApiKeyExpiryNotified`.
	 * The standing keys — not revoked — whose `expiresAt` is after `now` and at
	 * or before `before`, and that have no `expiryNotifiedAt`, in id order,
	 * paged as `listUserApiKeys` is.
	 */
	listExpiringApiKeys(
		request: ApiKeyExpiringRequest,
	): Promise<CursorPage<ApiKeyRecord>>;

	/**
	 * **Optional capability `expiryNotice`.** Records `expiryNotifiedAt = at`
	 * — **a conditional write**: only on a key that exists and has none yet.
	 * `true` when this call wrote; `false` for no such key or one already
	 * notified, which keeps its first instant. Of concurrent calls on one key,
	 * exactly one answers `true`.
	 */
	markApiKeyExpiryNotified(id: ApiKeyId, at: Date): Promise<boolean>;
}

/**
 * API keys: the base methods, and each optional capability's pair. The pairs
 * are optional here so that a class can still `implements ApiKeyStore`; an
 * adapter that has a capability also implements its interface
 * (`implements ApiKeyStore, ApiKeyBoundMethods`), which makes half a pair a
 * compile error naming the missing method. `janus()` refuses half a pair at
 * wiring either way (`assertApiKeyStore`).
 */
export interface ApiKeyStore
	extends ApiKeyStoreBase,
		Partial<ApiKeyBoundMethods>,
		Partial<ApiKeyUserBoundMethods>,
		Partial<ApiKeyExpiryNoticeMethods>,
		Partial<ApiKeyUpdateMethods> {}
