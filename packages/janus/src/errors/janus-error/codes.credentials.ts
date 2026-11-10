/** What a sign-in with a password refuses. */
export type CredentialCode =
	/**
	 * The password is shorter than the policy's minimum. Reports the policy,
	 * never the password.
	 */
	| 'PASSWORD_TOO_SHORT'
	/**
	 * The login and the password do not match: no such login, no password set,
	 * or the wrong one — **one code for the three**, so a response cannot tell
	 * which accounts exist. `reason` tells them apart for your logs and your
	 * rate limiter, and never belongs in a response body. Past the passwords
	 * one login may try in a window, the right one too, with `reason:
	 * 'throttled'` and `retryAfter`, the seconds until the next window.
	 */
	| 'CREDENTIALS_INVALID'
	/**
	 * A stored hash whose prefix names no wired verifier — typically an import
	 * from a system whose format this core cannot read. Reports the prefix,
	 * never the hash.
	 */
	| 'HASH_UNSUPPORTED'
	/**
	 * The user is inactive: the record and its password are kept, and every
	 * sign-in is refused. Only told to somebody who gave the right password.
	 */
	| 'USER_INACTIVE'
	/**
	 * The password was right and the e-mail was never verified, on a user type
	 * with `password.requireVerifiedEmail`: no session is opened. Only told to
	 * somebody who gave the right password. Also `social.complete` creating a
	 * user from a provider that does not vouch for its e-mail: no account is
	 * created, `provider` is carried.
	 */
	| 'EMAIL_UNVERIFIED';
