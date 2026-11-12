/** What a token, a one-time code, a second factor and a step-up refuse. */
export type OneTimeCode =
	/** No token holds that secret. */
	| 'TOKEN_UNKNOWN'
	/**
	 * The token was already spent. Told apart from `TOKEN_UNKNOWN` for the
	 * message only — both are refusals, and the outcome is the same.
	 */
	| 'TOKEN_SPENT'
	/**
	 * The token existed and its expiry has passed. It is spent all the same,
	 * so it cannot be retried.
	 */
	| 'TOKEN_EXPIRED'
	/**
	 * The token was sent to an e-mail the user no longer has — or, for
	 * `changeEmail`, asked while the user held an e-mail they no longer have.
	 * Confirming it would verify an address nobody holds any more, so it is
	 * spent and refused.
	 */
	| 'TOKEN_STALE'
	/**
	 * A one-time code that does not match: a wrong TOTP code, or one already
	 * used. Carries `attemptsLeft` when the code was checked against a
	 * challenge: what is left of its attempts, and `0` once the last one spent
	 * it — or against `regenerateRecoveryCodes`' window: what is left of the
	 * user's five, and `0` past them, when no code is compared at all — then
	 * with `reason: 'throttled'` and `retryAfter`, the seconds until the
	 * window frees, which a new challenge does not shorten. A challenge whose
	 * own tries are spent carries neither.
	 */
	| 'CODE_INVALID'
	/**
	 * Too many e-mails asked for one address — or for one user, once signed
	 * in — in this window: `magicLink.request`, `signInCode.request`,
	 * `resetPassword.request`, `verifyEmail.send`, `changeEmail.send`, or `stepUp.request` by
	 * e-mail. Nothing was issued, so there is nothing to send. Carries
	 * `retryAfter`, the seconds until the next window. An address nobody
	 * holds is refused alike, so a response may carry it without telling who
	 * has an account.
	 */
	| 'MAIL_THROTTLED'
	/**
	 * `magicLink.request`, `prepare` or `confirm` while `janus({ magicLink: {
	 * enabled: false } })` switches magic-link sign-in off. Refused before any
	 * store access: nothing was issued, counted or sent, and no token spent.
	 */
	| 'MAGIC_LINK_DISABLED'
	/** `activate` before `enroll`: the user has no second factor waiting. */
	| 'SECOND_FACTOR_NOT_ENROLLED'
	/**
	 * `enroll` or `activate` on a user whose second factor is already active.
	 * `disable` it first: enrolling again must not quietly switch it off.
	 */
	| 'SECOND_FACTOR_ACTIVE'
	/**
	 * The session proved who it is longer ago than the action asks —
	 * `assertFresh`, and `fresh()` in `@softistx/janus-hono`. Not a denial: ask
	 * for a step-up, and the same request goes through once it is confirmed.
	 * Carries `userId`.
	 */
	| 'STEP_UP_REQUIRED';
