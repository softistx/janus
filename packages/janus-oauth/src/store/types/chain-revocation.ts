/** Ending one chain of a grant's tokens: the store's optional capability. */

import type { OAuthGrantId } from './ids';

/** One chain of a grant, by name. */
export interface OAuthTokenChain {
	readonly grantId: OAuthGrantId;
	/** Absent names the tokens of the grant that have no `chainId`, and only those. */
	readonly chainId?: string;
}

/** What one `revokeTokenChain` call ended, and what the grant still holds. */
export interface OAuthChainRevocationCounts {
	/** Access tokens this call revoked. */
	readonly accessTokens: number;
	/** Refresh tokens this call revoked, spent (rotated) ones included. */
	readonly refreshTokens: number;
	/**
	 * Tokens of the grant, **of any chain**, neither revoked, rotated nor
	 * lapsed at `at`: what still gives access once the call is done.
	 */
	readonly standing: number;
}

/**
 * The store's optional `chainRevocation` capability, part of `OAuthStore`:
 * without it, revoking a refresh token revokes its whole grant.
 */
export interface OAuthChainRevocation {
	/**
	 * **Optional capability, `chainRevocation`.** Sets `revokedAt` to `at` on
	 * every token of the grant whose `revokedAt` is `null` and whose `chainId`
	 * is exactly `chain.chainId`, spent (rotated) and lapsed ones included.
	 * **An absent `chainId` matches only records that have none**, never every
	 * record. The grant is left as it is.
	 *
	 * Refresh tokens are closed first, then access tokens, and the pass is
	 * **repeated until one closes nothing** (with a bound on the number of
	 * passes), so a successor inserted during a pass is closed by the next.
	 * The counts are of all passes, `standing` is read after the last one.
	 * A store that takes it keeps the `chainId` of every token it is given,
	 * rotations included. An outage **throws**.
	 */
	revokeTokenChain?(
		chain: OAuthTokenChain,
		at: Date,
	): Promise<OAuthChainRevocationCounts>;
}
