import type { PasskeyRefusalReason } from '../../auth/passkeys/verifier';

/** One thing that was wrong with a user's fields, at one path. */
export interface Issue {
	/** The path inside the fields, as the schema reported it: `['address', 'city']`. */
	readonly path: readonly (string | number)[];
	readonly message: string;
}

/**
 * Why a sign-in was refused, for your logs and rate limiter. `throttled`:
 * too many passwords tried at the login in this window, and none compared.
 *
 * **Never put it in a response body.** `unknownLogin` is an account
 * enumeration oracle.
 */
export type CredentialRefusal =
	| 'unknownLogin'
	| 'noPassword'
	| 'wrongPassword'
	| 'passkey'
	| 'throttled';

/**
 * Why the provider of a social flow failed, for your logs: `denied` when the
 * user or the provider refused the authorization (`access_denied`),
 * `refused` for any other protocol failure, `unreachable` when the provider
 * could not be reached. **Never belongs in a response body.**
 */
export type ProviderRefusal = 'denied' | 'refused' | 'unreachable';

/**
 * Why an invitation code was refused, on `INVITATION_INVALID` for a `code`:
 * `unknown` (no such code, or one nothing tells from it), `expired`
 * (pending, past its lifetime), `accepted` or `revoked`. The code is the
 * invitee's own secret, so naming the reason discloses nothing they do not
 * hold; `janus-graphql` puts it in `extensions.reason`.
 */
export type InvitationRefusal = 'unknown' | 'expired' | 'accepted' | 'revoked';

/**
 * What an error may carry beside its code.
 *
 * **No field here ever holds a secret.** Not a password, not a hash, not a
 * session token, not a token secret, not a token's hash, and not a connection
 * URI — a connection string holds a password, and the specs assert its absence
 * from every message. Nor a login: a message reports a shape, never a value,
 * and a conflict carries the login in `login`.
 */
export interface JanusErrorOptions {
	readonly userId?: string;
	readonly userType?: string;
	/** The login a conflict names: an address, never a secret. */
	readonly login?: string;
	/**
	 * Why a sign-in was refused; `'throttled'` on a `CODE_INVALID` the user's
	 * app-code window refused — wait `retryAfter`, a new challenge does not
	 * help; or `'apiKey'` on `STEP_UP_REQUIRED`, when the caller is an API key,
	 * which can never be fresh; or, on `PASSKEY_INVALID`, why the browser's
	 * response did not verify; or, on `INVITATION_INVALID` for a `code`, why
	 * the code was refused; or, on `SOCIAL_STEP_UP_UNMET`, which part of the
	 * step-up was not proven (`'acr'` or `'authTime'`).
	 */
	readonly reason?:
		| CredentialRefusal
		| ProviderRefusal
		| PasskeyRefusalReason
		| InvitationRefusal
		| 'acr'
		| 'authTime'
		| 'apiKey';
	/** The social provider a refusal names: the application's own name for it. Never an account id. */
	readonly provider?: string;
	/**
	 * On a refusal of `social.complete` raised after the flow was
	 * authenticated: the path the flow was started with, so a redirect can send
	 * the visitor back where they were — or `null` for none. **Not for logs**,
	 * and never set on `FLOW_MISMATCH` or `FLOW_EXPIRED`, whose cookie nobody
	 * vouched for.
	 */
	readonly returnTo?: string | null;
	/**
	 * On a refusal of `social.complete`: whether the flow was spent. `false` for
	 * a cookie or `state` refused before anything was spent — keep the cookie,
	 * the real callback may still come; `true` once it was, so clear it.
	 */
	readonly flowSpent?: boolean;
	/** The prefix of a hash whose format is unknown. Never the hash. */
	readonly hashPrefix?: string;
	readonly expectedVersion?: number;
	readonly actualVersion?: number;
	readonly issues?: readonly Issue[];
	/** The minimum the policy requires. Never the password that failed it. */
	readonly minLength?: number;
	/** The port method being called: `insertUser`, `consumeToken`. */
	readonly operation?: string;
	/** Which store slot: the sentence should say which store to change. */
	readonly slot?:
		| 'users'
		| 'sessions'
		| 'tokens'
		| 'relations'
		| 'apiKeys'
		| 'invitations'
		| 'socialLinks'
		| 'passkeys';
	/** The permission being checked, in the notation: `record:r1#view`. */
	readonly permission?: string;
	/** The depth a check may walk. */
	readonly maxDepth?: number;
	/** The standing API keys one user may hold. */
	readonly maxActive?: number;
	/** Which input `API_KEY_INVALID` or `INVITATION_INVALID` refuses. */
	readonly field?:
		| 'name'
		| 'lifetime'
		| 'scopes'
		| 'bound'
		| 'owner'
		| 'actor'
		| 'details'
		| 'grace'
		| 'expiresAt'
		| 'scope'
		| 'email'
		| 'role'
		| 'locale'
		| 'invitedBy'
		| 'ref'
		| 'type'
		| 'code';
	/**
	 * What is left of a challenge's attempts after a code that did not match
	 * — or of the user's window, for `regenerateRecoveryCodes`.
	 */
	readonly attemptsLeft?: number;
	/**
	 * Seconds until a throttled request may be made again — a sign-in past
	 * its passwords, an app's code past the user's window, or a request past
	 * its e-mails: the end of the window,
	 * rounded up. A client may read it; the `Retry-After` header takes it as
	 * it is.
	 */
	readonly retryAfter?: number;
	readonly cause?: unknown;
}
