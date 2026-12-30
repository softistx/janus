/** Counting the tolerated uses of a spent refresh token: the store's optional capability. */

import type { SecretHash } from './ids';

/**
 * The store's optional method behind `lifetimes.refreshReuseGrace`, part of
 * `OAuthStore`: without it the server refuses to start with the grace on.
 */
export interface OAuthRefreshReuse {
	/**
	 * **Optional capability**, required by `lifetimes.refreshReuseGrace`.
	 * Claims one tolerated use of a spent refresh token: when `tokenHash`
	 * names a token that is rotated (`rotatedAt` set), not revoked, and was
	 * claimed fewer than `limit` times, adds one to its count and answers
	 * `true`. Otherwise answers `false` and writes nothing.
	 *
	 * **One conditional update, never a read then a write**: of concurrent
	 * calls on one token, no more than `limit` in all answer `true`. A token
	 * stored before this method existed counts as never claimed. The count is
	 * the store's own: `findRefreshToken` and `rotateRefreshToken` do not
	 * answer it, and it goes with the record. An outage **throws**.
	 */
	claimRefreshReuse?(tokenHash: SecretHash, limit: number): Promise<boolean>;
}
