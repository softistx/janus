/** What a social flow and a passkey refuse. */
export type SocialAndPasskeyCode =
	/**
	 * The social flow named by the cookie is unknown, already used, or lapsed
	 * (`tokens.socialFlow`, ten minutes by default): start the sign-in or the
	 * link again. The flow is spent either way.
	 */
	| 'FLOW_EXPIRED'
	/**
	 * The callback does not belong to the flow the cookie holds: no cookie, a
	 * `state` that is not this flow's, a cookie whose contents were changed, or
	 * a link flow completed by someone other than the user who started it.
	 */
	| 'FLOW_MISMATCH'
	/**
	 * `social.complete` was told the `purpose` it expects (`'signIn'` or
	 * `'link'`) and the flow is of the other kind. The flow is spent; nothing
	 * was exchanged with the provider, linked or signed in. Carries
	 * `flowSpent`.
	 */
	| 'FLOW_PURPOSE_MISMATCH'
	/**
	 * The `returnTo` given to `social.start` or `social.link` is not a path of
	 * this site: it must start with a single `/`, with no `\`, no empty or `.`
	 * segment and no scheme. Nothing was started.
	 */
	| 'RETURN_TO_INVALID'
	/**
	 * The provider failed or refused: an error at its authorization endpoint,
	 * a token exchange that failed, an ID token that did not verify, an
	 * unreachable provider. **502**; carries `reason` (`denied`, `refused` or
	 * `unreachable`) for your logs, never for a response body.
	 */
	| 'PROVIDER_ERROR'
	/**
	 * The provider name is not one the user type configures under
	 * `social.providers`. Carries `provider`.
	 */
	| 'SOCIAL_PROVIDER_UNKNOWN'
	/**
	 * The flow asked for a step-up (`stepUp: { acrValues, maxAge }`) and the
	 * identity the provider answered does not prove it: no `acr`, one that was
	 * not asked for, no `authTime` or one that is too old; or the provider no
	 * longer supports it. **403**; the flow is spent, nobody signed in or
	 * linked. Carries `provider`, `returnTo` and `flowSpent`; `reason`
	 * (`acr` or `authTime`) is for your logs, never for a response body.
	 */
	| 'SOCIAL_STEP_UP_UNMET'
	/**
	 * Nobody holds the e-mail of this social account, and the user type does
	 * not configure `social.signUp`: no account was created.
	 */
	| 'SIGN_UP_DISABLED'
	/**
	 * A user of this type holds the provider's e-mail, but the provider or the
	 * local account does not vouch for it: linking them would hand the account
	 * to whoever controls the unverified side. Nothing was linked. Carries
	 * `provider`.
	 */
	| 'EMAIL_NOT_VERIFIED_FOR_LINK'
	/**
	 * The social account is already linked to another user, or to a user of
	 * another type: one account links to one user. Carries `provider`.
	 */
	| 'SOCIAL_ACCOUNT_TAKEN'
	/**
	 * `social.unlink` would leave the user no way to sign in: no password, no
	 * other link, and no verified e-mail to sign in with on a passwordless
	 * type. Nothing was deleted. Carries `provider`.
	 */
	| 'LAST_SIGN_IN_METHOD'
	/**
	 * The response a passkey registration was given does not verify (`reason`
	 * says why: a wrong challenge or origin, a bad attestation, …), or the name
	 * given to `passkeys.register` or `passkeys.rename` is not acceptable
	 * (`field: 'name'`). The registration's challenge is spent in the first
	 * case: ask for new options.
	 */
	| 'PASSKEY_INVALID'
	/** The credential is already registered: by this user or by another. Nothing was stored. */
	| 'PASSKEY_TAKEN'
	/**
	 * The user already holds `passkeys.maxPerUser` passkeys: `passkeys.register`
	 * stored none and spent nothing. Remove one, then register. Carries
	 * `maxActive` and `userId`.
	 */
	| 'PASSKEY_LIMIT';
