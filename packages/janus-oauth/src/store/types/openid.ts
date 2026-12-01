/**
 * What OpenID Connect adds to a record, all optional: a store written before
 * OpenID Connect keeps working (it never sees the keys), and one that stores
 * them answers them back as written. **Absent means "not given"**, never
 * `null`.
 */
export interface OAuthRequestOpenId {
	/** The client's `nonce`, carried to the ID Token it asked for. */
	readonly nonce?: string;
}

/** What the user's authentication adds, carried from the decision to the tokens. */
export interface OAuthOpenIdFields extends OAuthRequestOpenId {
	/** When the user last proved who they are (OpenID Connect `auth_time`). */
	readonly authTime?: Date;
	/** Authentication Methods References (RFC 8176), e.g. `['pwd', 'otp']`. */
	readonly amr?: readonly string[];
	/** The Authentication Context Class Reference reached (OpenID Connect `acr`). */
	readonly acr?: string;
	/**
	 * The janus session the user authenticated in (OpenID Connect `sid`, and
	 * Back-Channel Logout 1.0 §2.1): what a sign-out names to reach the clients
	 * of that session. Absent when the approval had no session.
	 */
	readonly sid?: string;
}
