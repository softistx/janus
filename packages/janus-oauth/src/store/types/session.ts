import type { OAuthClientId, OAuthGrantId } from './ids';

/** One grant that holds a standing token issued under a session, as `listGrantsBySid` answers it. */
export interface OAuthSessionGrant {
	readonly grantId: OAuthGrantId;
	readonly clientId: OAuthClientId;
}

/** The store's optional session-grant capability, part of `OAuthStore`. */
export interface OAuthSessionGrants {
	/**
	 * **Optional capability, `session`.** The grants that hold a standing
	 * token issued under the session `sid` (the OpenID Connect `sid` the
	 * approval recorded on its tokens), one entry per grant, in grant id
	 * order; `[]` for a session without. A token stands when it is not
	 * revoked and `expiresAt > now`, and, for a refresh token, not rotated:
	 * the successor of a rotation carries the same `sid`. It is what
	 * back-channel logout reads to name the clients of a session. A store
	 * that does not implement it leaves the caller to send subject-wide
	 * logout tokens.
	 */
	listGrantsBySid?(
		sid: string,
		now: Date,
	): Promise<readonly OAuthSessionGrant[]>;
}
