/**
 * `signUp` on `signInCode` and `magicLink`: whether the first e-mailed code
 * or link of an address nobody holds creates its user, once confirmed.
 */

/**
 * Asked at confirmation, once the inbox is proved and just before the user is
 * written, never for an address somebody holds. **Only `true` creates**:
 * anything else refuses with `TOKEN_UNKNOWN`, and an error thrown reaches the
 * caller of `confirm`. The code or link is spent either way.
 */
export type EmailSignUpCheck = (identity: {
	/** The address the code or link reached, trimmed and in lower case. */
	readonly email: string;
	/** The user type about to be created. */
	readonly userType: string;
}) => boolean | Promise<boolean>;

/** `true` to create every address, or a {@link EmailSignUpCheck} to choose. */
export type EmailSignUp = boolean | EmailSignUpCheck;

/** The sign-up opt-in of `signInCode` and of `magicLink`, one each per user type. */
export interface EmailSignUpConfig {
	/**
	 * `false` when absent: `request` answers `null` for an address nobody of
	 * the type holds. `true`, or a function: it issues for that address too,
	 * with `user: null`, writing no user; `confirm` then creates the user from
	 * `{ [email]: address }` with the e-mail proved, and answers
	 * `created: true`. The type's login must be its e-mail, and its schema must
	 * accept the address alone.
	 */
	readonly signUp?: EmailSignUp;
}
