/**
 * What this package refuses, as a string a caller can switch on.
 *
 * Every code is a **refusal at call time, on a value that could have come from
 * a request** — which is the rule that decides whether something belongs here
 * or stays a bare `TypeError`. A refusal that can only come from how the
 * application was wired (`janus()` with no schema, a lifespan that is
 * not a duration, a store missing a method) throws a plain `TypeError`
 * instead: no request handler should ever answer one, so no handler needs to
 * tell it apart from the others.
 *
 * The codes are `SCREAMING_SNAKE`, and that is not an exception to this
 * repository's camelCase rule — they are data values, not API identifiers, the
 * same shape `code` has in `@softistx/mongo` and `@softistx/redis`. Every *key* in
 * this package is camelCase.
 */
export type JanusErrorCode =
	/**
	 * The store could not answer — a refused connection, a timeout, a primary
	 * stepping down, a deserialisation failure, a bug in the adapter.
	 *
	 * **Never a negative answer.** A handler answers 503 and lets the visitor
	 * retry. Mapping this to a 404, to `null` or to `false` turns an outage
	 * into a silent lockout: every user is told they do not exist.
	 * That failure has been measured twice in this organisation, two days
	 * apart, and it is the reason this package's port is specified rather than
	 * merely documented.
	 */
	| 'STORE_FAILED'
	/**
	 * The store answered, and there is no such record.
	 *
	 * Raised by the `get*` calls, never by the `find*` calls — those return
	 * `null`, which is a value the caller decides what to do with.
	 */
	| 'NOT_FOUND'
	/**
	 * The login — an e-mail, a username — is already held by another user of
	 * the same type.
	 *
	 * Raised by the **store's own unique constraint** and surfaced here, never
	 * decided by reading first: two concurrent sign-ups both pass a read, and
	 * only a constraint refuses one of them. Carries `login` and `userType`.
	 * Also by `changeEmail.confirm`, when the new address was taken since the
	 * link was sent: the token is spent, and nothing is written.
	 */
	| 'LOGIN_TAKEN'
	/**
	 * The record changed since it was read: the version it was expected to
	 * hold is no longer the version it holds, and **nothing was written**.
	 * Read it again and retry. Carries `expectedVersion` and `actualVersion`.
	 */
	| 'VERSION_CONFLICT'
	/**
	 * Another pending invitation already holds the same scope and address, so
	 * a write that would make one pending again was refused and **nothing was
	 * written**. Thrown by an invitation store as `StoreConflict('pending')`.
	 */
	| 'INVITATION_PENDING'
	/**
	 * The fields failed the user type's schema. Carries `issues`, whose paths
	 * are the fields' own, so a handler can answer 400 field by field.
	 */
	| 'USER_INVALID'
	/**
	 * The avatar id given to `avatar.set` is not a non-empty string of at most
	 * 512 characters that every store can keep (no NUL, no lone surrogate).
	 * Nothing was read or written. Reports the shape, never the id.
	 */
	| 'AVATAR_ID_INVALID'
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
	| 'EMAIL_UNVERIFIED'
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
	| 'STEP_UP_REQUIRED'
	/** A cursor this store did not mint, or one written for another ordering.
	 * Never a silent first page: a caller paging a list would loop for ever. */
	| 'INVALID_CURSOR'
	/**
	 * The wired store does not implement the optional capability this call
	 * needs. Names the method and the slot, so the sentence says which store to
	 * change or which call to stop making.
	 */
	| 'UNSUPPORTED'
	/**
	 * A permission check walked deeper than `maxDepth` relations without an
	 * answer. **Not a refusal**: an evaluation that stopped half-way has not
	 * decided anything, and answering `false` would hide a model that is too
	 * deep behind denials nobody can explain. A cycle in the data is not this —
	 * it is cut, silently. Carries `permission` and `maxDepth`.
	 */
	| 'PERMISSION_DEPTH'
	/**
	 * The user already holds `maxActive` standing API keys: `apiKeys.create`
	 * made none (a key inserted by a race is revoked again). Revoke one, then
	 * create. Carries `maxActive` and `userId`.
	 */
	| 'API_KEY_LIMIT'
	/**
	 * The name or the lifetime given to `apiKeys.create` is not acceptable: a
	 * name that is empty or longer than 100 characters once trimmed, or a
	 * lifetime `janus({ apiKeys: { lifetimes } })` does not list. Nothing was
	 * written. Carries `field`, `'name'` or `'lifetime'`.
	 */
	| 'API_KEY_INVALID'
	/**
	 * The invitation is not one to act on: `invitations.preview` or `accept`
	 * was given a code that names no pending invitation (unknown, malformed,
	 * accepted, revoked or lapsed — **one code for all**, so a response cannot
	 * tell which codes exist; `accept` also answers it for a deactivated user,
	 * and to the loser of a race over the same invitation), or `invitations.issue` was given a field it cannot
	 * keep. Nothing was written. For an input, `field` names it.
	 */
	| 'INVITATION_INVALID'
	/**
	 * The scope already holds `maxPending` pending invitations that have not
	 * lapsed: `invitations.issue` made none. Revoke one, or wait for one to
	 * lapse. Carries `maxActive`, the limit.
	 */
	| 'INVITATION_LIMIT'
	/**
	 * `invitations.resend` or `invitations.revoke` named an invitation that is
	 * accepted or revoked, so there is nothing to send again or take back.
	 * Nothing was written.
	 */
	| 'INVITATION_NOT_PENDING'
	/**
	 * `invitations.accept` needs a password and was given none: the invitee
	 * has no usable account yet (a new user, or an e-mail never proved), so
	 * the password they choose is what they sign in with. The invitation is
	 * left pending and can be accepted again with one.
	 */
	| 'PASSWORD_REQUIRED'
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
