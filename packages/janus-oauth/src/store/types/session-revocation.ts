/** Ending what one sign-in session obtained: the store's optional capability. */

/** What one `revokeSession` call ended, counted: a record ended earlier is not counted again. */
export interface OAuthSessionRevocationCounts {
	/** Access tokens this call revoked. */
	readonly accessTokens: number;
	/** Refresh tokens this call revoked, spent (rotated) ones included. */
	readonly refreshTokens: number;
	/** Unconsumed authorization codes this call deleted. */
	readonly codes: number;
	/** Approved, unconsumed device authorizations this call denied. */
	readonly deviceAuthorizations: number;
}

/**
 * The store's optional `sessionRevocation` capability, part of `OAuthStore`:
 * both methods or neither. A `sid` is the sign-in session an approval was made
 * from (`OAuthOpenIdFields`); several sessions of a user share one grant, so
 * neither method touches a grant.
 */
export interface OAuthSessionRevocation {
	/**
	 * **Optional capability, `sessionRevocation`, with `isSessionRevoked`.**
	 * Ends everything issued under `sid`, **in this order, which is the
	 * contract**:
	 *
	 * 1. writes the tombstone of `sid`, lapsing at `until`, and makes it
	 *    readable. Idempotent: the later `until` of two calls is kept;
	 * 2. **deletes** the unconsumed codes with that `sid`. Never marks them
	 *    consumed, which would read as a replay and revoke the grant. A
	 *    consumed code stays, for replay detection;
	 * 3. sets the approved, unconsumed device authorizations with it to
	 *    `denied`;
	 * 4. sets `revokedAt` to `at` on every access and refresh token with it
	 *    whose `revokedAt` is `null`, spent (rotated) ones included.
	 *
	 * The tombstone and the sweep are **never one transaction**: a writer that
	 * stored a record the sweep missed must find the tombstone. A second call
	 * sweeps what was stored since the first. Grants are left as they are.
	 */
	revokeSession?(
		sid: string,
		options: { readonly at: Date; readonly until: Date },
	): Promise<OAuthSessionRevocationCounts>;
	/**
	 * **Optional capability, `sessionRevocation`, with `revokeSession`.**
	 * Whether `sid` has a tombstone with `until > now`. An outage **throws**,
	 * never answers `false`.
	 */
	isSessionRevoked?(sid: string, now: Date): Promise<boolean>;
}
