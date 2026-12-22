/** What API keys and invitations refuse. */
export type KeyAndInvitationCode =
	/**
	 * The user already holds `maxActive` standing API keys: `apiKeys.create`
	 * made none (a key inserted by a race is revoked again). Revoke one, then
	 * create. Carries `maxActive` and `userId`.
	 */
	| 'API_KEY_LIMIT'
	/**
	 * The service key `apiKeys.updateOwned` or `apiKeys.rotateOwned` was asked
	 * to change no longer stands: it is revoked, lapsed, or already replaced by
	 * a rotation (a racing rotation won). Nothing was written, and a key made
	 * for the rotation is revoked again. Read the key again.
	 */
	| 'API_KEY_NOT_STANDING'
	/**
	 * The name, lifetime, scopes or bound object given to `apiKeys.create` is
	 * not acceptable: a name that is empty or longer than 100 characters once
	 * trimmed, a lifetime `janus({ apiKeys: { lifetimes } })` does not list,
	 * scopes that are not 1 to 32 scope tokens, or a bound object that is not
	 * `{ type, id }`. Nothing was written. Carries `field`: `'name'`,
	 * `'lifetime'`, `'scopes'`, `'bound'`, `'owner'`, `'details'`,
	 * `'expiresAt'` (a service key's exact expiry that is no future date, or is
	 * given with a lifetime) or, for a rotation, `'grace'`.
	 */
	| 'API_KEY_INVALID'
	/**
	 * `apiKeys.createService` was refused: the application's
	 * `apiKeys.service.authorize` hook answered `false` for this user, owner
	 * and scopes. Nothing was written.
	 */
	| 'API_KEY_REFUSED'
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
	 * The application's `invitations.beforeAccept` hook refused the
	 * acceptance, or `invitations.acceptAs` was given a user who does not hold
	 * the invited address or has not verified it. Nothing was written: the
	 * invitation is still pending, no user was made or changed, and it can be
	 * accepted later.
	 */
	| 'INVITATION_REFUSED'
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
	| 'PASSWORD_REQUIRED';
