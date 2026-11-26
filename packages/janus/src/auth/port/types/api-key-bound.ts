/** The optional capabilities `bound` and `userBound` of an API key store. */

import type { Id } from '../../../ids/id';
import type { CursorPage } from '../../../pagination/cursor-page';
import type { ApiKeyBound, ApiKeyPageRequest, ApiKeyRecord } from './api-keys';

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
