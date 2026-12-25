# Errors

This page is for turning what `@softistx/janus` throws into a response: the error
classes, every code, what each carries, and the one rule behind them. When you
have an error message in hand and want its cause, see
[troubleshooting](../troubleshooting.md).

```ts
import { JanusError, statusOf } from '@softistx/janus';

export function toResponse(error: unknown): Response {
	if (!(error instanceof JanusError)) throw error;
	const body = error.code === 'CODE_INVALID' ? { code: error.code, attemptsLeft: error.attemptsLeft } : { code: error.code };
	return Response.json(body, { status: statusOf(error.code) });
}
```

`statusOf(code)` is the table under [The codes](#the-codes), exported so every
integration answers a code the same way — `@softistx/janus-hono`'s `statusOf` is
this one. It answers `JanusErrorStatus`, a union of the ten statuses it can
give (`400 | 401 | 403 | 404 | 409 | 429 | 500 | 501 | 502 | 503`), so a framework whose
response takes a narrower type than `number` accepts it as it is.

`JanusErrorCode` is a union of forty-three string literals, and `statusOf` is a
`switch` over it that is exhaustive: when a code is added, it stops compiling
instead of answering `undefined` — and so does a `switch` of your own.

## The one rule

**An absence is `null`. A failure throws.** A call that can find nothing
answers `null`, `false` or an empty page. A store that cannot answer — a
refused connection, a timeout, a primary stepping down, a bug in the adapter —
rejects with `STORE_FAILED`. Answer 503. Mapping it to a 404, to `null` or to
`false` turns an outage into a silent lockout: every user is
told they do not exist.

## Two kinds of refusal

| Thrown | When | Class |
| --- | --- | --- |
| At **call** time, on a value that could have come from a request | a taken login, a wrong password, a spent token, an outage | a `JanusError` subclass, with a `code` |
| At **wiring** time, from how you called the library | a lifespan that is not a duration, a store missing a method, a model with a loop, a malformed tuple string, a sealing key removed while secrets sealed or recovery codes hashed with it are stored, a user with an active second factor signing in through a `janus()` given no `secondFactor` | a bare `TypeError` |

No request handler should ever answer a `TypeError` — it is a bug in the code
that wired the library, so no handler needs to tell it apart.

## The codes

| Code | Class | Status | When | Carries |
| --- | --- | --- | --- | --- |
| `STORE_FAILED` | `StoreFailure` | 503 | A store could not answer. **Never a negative answer** | `slot`, `operation`, `cause` |
| `NOT_FOUND` | `NotFoundError` | 404 | `get`, `getUser`, `signInProven`, `verifyEmail.proveFirst`, or a write to a user who is gone. `find*` answers `null` instead | `userId` |
| `EMAIL_CHANGE_NEEDS_PROOF` | `EmailChangeNeedsProofError` | 409 | `update` would move the e-mail of a user who holds a second factor (active or waiting) or a passkey: the new address is unproved and its first proof would drop them. Nothing was written. Use [`changeEmail`](email-flows.md#changeemail), which proves the new address and keeps them | `userId`, `userType` |
| `PHONE_CHANGE_NEEDS_PROOF` | `PhoneChangeNeedsProofError` | 409 | A phone number that needs proving first: `update` would set or move the phone of a user who holds a second factor or a passkey; a factor or passkey would be enrolled while the number is unproved; or, on a type with both channels, `phoneCode.confirm` was given a code for an unproved number on an account whose e-mail is proved — the account is untouched and the number detached. See [the phone code guide](phone-code.md#a-factor-a-passkey-and-an-unproved-number) | `userId`, `userType` |
| `LOGIN_TAKEN` | `StoreConflict` (`on: 'login'`) | 409 | Another user of the same type holds the login — on `changeEmail.confirm`, the new address; on `create(fields, { id })`, a user already holds the id (it carries `userId` and `userType`, not `login`) | `login`, `userType` |
| `VERSION_CONFLICT` | `StoreConflict` (`on: 'version'`) | 409 | `ifVersion` no longer matches; nothing was written. From `verifyEmail.confirm(token, { firstProof: true })`, a user written between the read and the proof. From `secondFactor.confirm` or `recover`, the same code used by two sign-ins at once: the other opened the session. From `verifyEmail.proveFirst`, which already retried once: the user was written again during the retry, or the write changed the e-mail address; nothing was proved. From `social.complete` replacing an unverified holder (`social.unverifiedHolder`), a user written between the read and the proof: start the flow again | `expectedVersion`, `actualVersion` |
| `INVITATION_PENDING` | `StoreConflict` (`on: 'pending'`) | 409 | An invitation store refused a write that would make an invitation pending while another pending one holds its scope and address. `invitations.issue` revokes the invitation that was pending when it began and retries; it surfaces when a concurrent issue won the place first (the loser never revokes that winner), or from a store called directly | |
| `USER_INVALID` | `UserInvalidError` | 400 | The fields failed the schema, or `create`'s `id` is no lowercase UUIDv7 (an issue at `id`) — or the phone number is in no international form (`is not a phone number in international form (E.164)`, from `phoneCode.request`, `create` and `update`), or a request sets `phoneVerified` (`set by janus, not by a request`), or a `phoneCode.confirm` sign-up's schema refuses the number alone — see [codes sent to a phone](phone-code.md) | `issues`, field by field |
| `AVATAR_ID_INVALID` | `AvatarIdInvalidError` | 400 | The id given to `avatar.set` is not a non-empty string of at most 512 characters that every store can keep. Nothing was read or written | `operation` — never the id |
| `PASSWORD_TOO_SHORT` | `CredentialError` | 400 | Below `password.minLength` | `minLength` — never the password |
| `CREDENTIALS_INVALID` | `CredentialError` | 401 | Unknown login, no password, or the wrong one — **one code for the three** — or a passwordless passkey sign-in (`passkeys.signIn`) that was not accepted, with `reason: 'passkey'` for every refused assertion (see [passkeys](passkeys.md#passkey-as-the-first-factor)) — and any password, the right one included, at a login past its attempts in the window — see [throttling](passwords.md#password-guessing-is-throttled) | `reason`, for your logs only; `retryAfter`, the seconds until the next window, when throttled |
| `HASH_UNSUPPORTED` | `CredentialError` | 400 | A stored hash no wired hasher reads | `hashPrefix` — never the hash |
| `MAGIC_LINK_DISABLED` | `MagicLinkDisabledError` | 404 | `magicLink.request`, `prepare` or `confirm` while `janus({ magicLink: { enabled: false } })`. Refused before any store access: nothing counted, issued, spent or sent | No extra field |
| `MAIL_THROTTLED` | `MailThrottledError` | 429 | A request that sends e-mail (`changeEmail.send` included, per user and per new address), or asks for a code to send to a phone (`phoneCode.request`, per number: `too many codes asked for this phone number`), was made too often for one address, number or user in the window — see [the mail throttle](email-flows.md#requests-that-send-e-mail-are-throttled). **Nothing was issued, spent or rotated**: the last link or code sent still works | `retryAfter`, the whole seconds to the end of the window, at least 1; `userType`; `userId` for the per-user flows, and for `changeEmail.send` whichever of its two counts refused. No `reason` |
| `USER_INACTIVE` | `UserInactiveError` | 403 | Deactivated; told only to someone who gave the right password, the right code, or a live sign-in link — or to the application, by `signInProven`, `verifyEmail.proveFirst` and `changeEmail.send` | `userId` |
| `EMAIL_UNVERIFIED` | `EmailUnverifiedError` | 403 | The right password on an address never verified, on a type with [`password.requireVerifiedEmail`](email-flows.md#verifying-at-sign-up-without-revealing-taken-addresses). No session was opened. Told only to somebody who knows the password. Also `secondFactor.enroll`, `secondFactor.activate`, `passkeys.registrationOptions` and `passkeys.register` for an unverified address, on a type that holds an e-mail: the first proof would remove the factor or passkey, so none is accepted before it. Also `apiKeys.create` for an unverified address, only on a type that holds an e-mail (a username-login type is not asked) — nothing is written. Also `social.complete` creating a user from a provider that does not vouch for its e-mail (or gave none): nobody is created | `userId`; `userType` on the factor, passkey and social cases; `provider` on the social case |
| `STEP_UP_REQUIRED` | `StepUpRequiredError` | 403 | `assertFresh`: the session proved who it is `maxAge` ago or more; `apiKeys.create` likewise, past `apiKeys.freshWithin`. Not a denial of the action — ask for a [step-up](step-up.md), then send the request again. With `reason: 'apiKey'`, the caller is an API key: it can never be fresh, so a step-up does not help | `userId`; `reason: 'apiKey'` for a key |
| `TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED`, `TOKEN_STALE` | `TokenError` | 400 | See [e-mail flows](email-flows.md#what-a-token-refusal-means). For a second factor's challenge: sign in again; for a sign-in code's, e-mailed or sent to a phone: request a new code — see [sign-in codes](sign-in-code.md#what-confirm-refuses) and [codes sent to a phone](phone-code.md#what-confirm-refuses) (`TOKEN_STALE` there: the user no longer has the number); for a sign-in link: ask for a new link — see [sign-in links](magic-link.md#what-confirm-refuses) | `userId` on `TOKEN_STALE` |
| `CODE_INVALID` | `TokenError` | 401 | A one-time code that does not match: a second factor's, or one already accepted — or a passkey assertion that does not verify (`confirmPasskey`, with the same `attemptsLeft`; see [passkeys](passkeys.md#signing-in-with-a-passkey)) — see [the second factor](second-factor.md#confirming-the-code-at-sign-in) — a recovery code not the user's, or already used — see [recovery codes](second-factor.md#signing-in-with-one) — or a sign-in code sent by e-mail or to a phone — see [sign-in codes](sign-in-code.md#attempts) and [codes sent to a phone](phone-code.md#attempts) | `attemptsLeft` from either `confirm` and from `recover`: what the challenge has left, `0` once it is spent — or `0` with `reason: 'throttled'` and `retryAfter` when the account's own second-step window (`secondFactor.throttle`, ten codes per 15 minutes across challenges) is full: the challenge is not spent, wait; from `regenerateRecoveryCodes`, `spendRecoveryCode` (and `stepUp.confirm` with an app's code), what the user's 15-minute window has left, `0` past the fifth — then with `reason: 'throttled'` and `retryAfter`, the seconds until the window frees: wait, a new challenge does not help; a spent challenge has neither, request a new one — see [regenerating them](second-factor.md#regenerating-them). None from `activate`. `userId` |
| `SECOND_FACTOR_NOT_ENROLLED` | `SecondFactorError` | 409 | `activate` before `enroll`; `regenerateRecoveryCodes` or `spendRecoveryCode` without an active factor; `confirm`, `recover` or `confirmPasskey` after the factor was disabled; `secondFactor.passkeyOptions` for a challenge whose user holds no passkey; `stepUp.request(user, { via: 'passkey' })` for a user with no passkey, or with no active TOTP while `passkeys.firstFactor` is off | `userId` |
| `SECOND_FACTOR_ACTIVE` | `SecondFactorError` | 409 | `enroll` or `activate` on a factor already active: `disable` it first | `userId` |
| `INVALID_CURSOR` | `InvalidCursorError` | 400 | A cursor this store did not mint. Never a silent first page | |
| `CURSOR_FILTER_MISMATCH` | `CursorFilterMismatchError` | 400 | `invitations.list({ after })` with a `nextCursor` issued for another scope, status, role, ref, lapsed or order. Never a page of the other list | |
| `UNSUPPORTED` | `UnsupportedError` | 501 | The wired store lacks an optional capability — `collectExpired` with neither `deleteExpiredSessions` nor `deleteExpiredTokens`, `sessions.list` / `sessions.revoke` without `listUserSessions`, or `social.countLinks` without `countSocialLinks` | `slot`, `operation` |
| `PERMISSION_DEPTH` | `PermissionDepthError` | 500 | A check or list walked past `maxDepth`. **Not a denial** | `permission`, `maxDepth` |
| `API_KEY_REFUSED` | `ApiKeyRefusedError` | 403 | `apiKeys.createService`, `updateOwned` or `rotateOwned` when `apiKeys.service.authorize` answered `false` for this user, owner and scopes, or `createServiceAsSystem` when `service.authorizeSystem` answered `false` or is not configured (no `userId`); nothing is written. See [Service keys](api-keys.md#service-keys) | `userId` |
| `API_KEY_LIMIT` | `ApiKeyLimitError` | 409 | `apiKeys.create` for a user who already holds `maxActive` standing keys, or `createService` / `createServiceAsSystem` / `rotateOwned` for an owner whose standing service keys (a key in grace included) fill `service.maxActive` (refused before anything is written); for `rotateOwned` the count is the owner's other standing service keys; the key a race inserted is revoked again. Revoke one, then create — see [API keys](api-keys.md#creating-a-key) | `maxActive`, `userId` |
| `API_KEY_INVALID` | `ApiKeyInvalidError` | 400 | `apiKeys.create` with a name empty, over 100 characters once trimmed, or holding a NUL or a lone surrogate, or a lifetime not among `apiKeys.lifetimes`, or a system `actor` that is not 1 to 200 characters, or (service keys) an `expiresAt` that is no valid future date or comes with a `lifetime`, or `scopes` that are not 1 to 32 scope tokens, or a `bound` that is not `{ type, id }`, or (service keys) `details` that are not a small JSON object, or a rotation `grace` that is neither `0` nor a duration, or is longer than `apiKeys.service.maxGrace` (`'7d'`). Nothing was written | `field`: `'name'`, `'lifetime'`, `'scopes'`, `'bound'`, `'owner'`, `'details'`, `'expiresAt'`, `'grace'` or `'actor'` |
| `API_KEY_NOT_STANDING` | `ApiKeyNotStandingError` | 409 | `apiKeys.updateOwned` or `rotateOwned` on a service key that is revoked, lapsed or already replaced (a rotation that lost a race to another one included: the new key it inserted is revoked again). Nothing is left written. See [Editing and rotating a service key](api-keys.md#editing-and-rotating-a-service-key) | none |
| `INVITATION_INVALID` | `InvitationInvalidError` | 400 | `invitations.preview`, `accept` or `acceptAs` given a code that names no pending, unlapsed invitation (unknown, malformed, accepted, revoked or lapsed: **one code for all**, told apart by `reason`: `'unknown'`, `'expired'`, `'accepted'` or `'revoked'`, the code being its holder's own secret; a deactivated user, a taken login and a lost race stay `'unknown'`; of two concurrent accepts the loser gets it too, and `accept` for a deactivated user answers it as well, so a code cannot tell whether an account exists; so do a taken login on the new user and a version that moved); `invitations.issue` given an email, name, role, locale or scope it cannot keep. Nothing was written — see [Invitations](invitations.md#errors) | `field`: `'code'` for a code, the input's name for `issue`; `reason` (`InvitationRefusal`) for a code |
| `INVITATION_LIMIT` | `InvitationLimitError` | 409 | `invitations.issue`, or `resend` of a lapsed invitation, into a scope that already holds `maxPending` invitations that have not lapsed, none of them this address's own. Revoke one, or wait for one to lapse | `maxActive`, the limit |
| `INVITATION_REFUSED` | `InvitationRefusedError` | 403 | `invitations.accept` or `acceptAs` refused by the `invitations.beforeAccept` hook, or `acceptAs` for a user who does not hold the invited address or has not verified it, before anything was written; the invitation is still pending — see [Invitations](invitations.md#errors) | |
| `INVITATION_NOT_PENDING` | `InvitationNotPendingError` | 409 | `invitations.resend` or `revoke` on an invitation that is accepted or revoked. Nothing was written | |
| `PASSWORD_REQUIRED` | `PasswordRequiredError` | 400 | `invitations.accept` for a person who has no usable account yet (a new user, or an e-mail never proved) and gave no `password`. Nothing was written and the invitation stays pending: ask for a password and call `accept` again | |
| `PASSKEY_INVALID` | `PasskeyError` | 400 | `passkeys.register`: the browser's response did not verify (`reason`: `malformed`, `challenge`, `origin`, `rpId`, `userVerification`, `signature`, `counterRegression`, `unsupported` — for your logs, never a body; the challenge is spent), or `passkeys.signInOptions({ rpId })` with an rpId that is neither the instance's nor a configured legacy one (`reason: 'rpId'`, nothing issued), or a name of `register` or `rename` that is empty, over 100 characters once trimmed, or holds a NUL or a lone surrogate (`field: 'name'`, nothing spent) | `reason`, `field`, `userId`, `userType` |
| `PASSKEY_TAKEN` | `PasskeyError` | 409 | `passkeys.register`: the credential is already registered, by this user or another. Nothing was stored | `userId`, `userType` |
| `PASSKEY_LIMIT` | `PasskeyLimitError` | 409 | `passkeys.register` for a user who already holds `passkeys.maxPerUser` passkeys (10 by default). Refused before the challenge is spent; remove one, then register | `maxActive`, `userId` |
| `FLOW_EXPIRED` | `SocialError` | 400 | `social.complete`: the flow the cookie names is unknown, already used or lapsed (`tokens.socialFlow`, ten minutes). Start again — see [social sign-in](social.md#what-complete-decides) | |
| `FLOW_MISMATCH` | `SocialError` | 400 | `social.complete`: no cookie, a malformed one, a `state` that is not the flow's, a cookie whose contents were changed, a link flow completed by somebody other than its user, a link flow started before the user's e-mail was proved, a sign-in whose link was removed while it ran, or a sign-in, step-up or link through a link older than the user's `socialLinksSince` | |
| `FLOW_PURPOSE_MISMATCH` | `SocialError` | 400 | `social.complete` was given a `purpose` (`'signIn'` or `'link'`) and the flow is of the other kind. The flow is spent; nothing was exchanged, linked or signed in — see [social sign-in](social.md#what-complete-decides) | `flowSpent: true` |
| `RETURN_TO_INVALID` | `SocialError` | 400 | `social.start` or `social.link`: `returnTo` is not a path of this site — see [`returnTo`](social.md#returnto). Nothing was started | |
| `PROVIDER_ERROR` | `SocialError` | 502 | The social provider failed or refused: an error at its authorization endpoint, a failed exchange, a token that did not verify, an unreachable provider, an identity the core cannot keep | `reason`: `'denied'`, `'refused'` or `'unreachable'`, for your logs only; `cause`; `provider` |
| `SOCIAL_PROVIDER_UNKNOWN` | `SocialError` | 404 | `social.start` or `social.link` for a provider the user type does not configure | `provider` |
| `SOCIAL_STEP_UP_UNMET` | `SocialError` | 403 | `social.complete`: the flow asked for a `stepUp` and the identity does not prove it — no `acr` or one not asked for, no `authTime` or one too old — or the provider no longer supports it. The flow is spent; nobody signed in or linked. See [step-up per request](social.md#step-up-per-request) | `provider`, `returnTo`, `flowSpent`, `reason` (`'acr'` or `'authTime'`, for logs only) |
| `SIGN_UP_DISABLED` | `SocialError` | 403 | `social.complete`: nobody holds the account's e-mail and the type has no `social.signUp`. **Reveals that no account exists** | `provider` |
| `EMAIL_NOT_VERIFIED_FOR_LINK` | `SocialError` | 409 | `social.complete`: a user holds the provider's e-mail, but the provider or the user's account does not vouch for it. Nothing was linked. An unverified account refuses by default; [`social.unverifiedHolder`](social.md#an-unverified-user-holds-the-e-mail) lets a provider that vouches replace it. **Reveals that an account exists** | `provider` |
| `SOCIAL_ACCOUNT_TAKEN` | `SocialError` | 409 | The provider account is already linked to another user, or to a user of another type: one account links to one user | `provider` |
| `LAST_SIGN_IN_METHOD` | `SocialError` | 409 | `social.unlink` would leave the user no password, no other link and, on a type with no password, no verified e-mail. Nothing was deleted | `provider` |

On `social.complete`, `returnTo` (not for logs) and `flowSpent` are set as the social guide describes: `returnTo` only after the flow was authenticated, never on `FLOW_MISMATCH`, `FLOW_PURPOSE_MISMATCH` or `FLOW_EXPIRED`.

Every class extends `JanusError`, which extends `Error`, so no `catch` block
needs ordering. Every field listed above is on `JanusError` itself, `undefined`
when it does not apply.

## Handling the ones that need care

```ts
import { CredentialError, JanusError, StoreFailure } from '@softistx/janus';

async function signIn(email: string, password: string): Promise<Response> {
	try {
		const { token } = await auth.signIn({ email, password });
		return Response.json({ token });
	} catch (error) {
		if (error instanceof CredentialError && error.code === 'CREDENTIALS_INVALID') {
			console.warn('sign-in refused', error.reason); // 'unknownLogin' | 'noPassword' | 'wrongPassword' | 'throttled' | 'passkey'
			if (error.retryAfter !== undefined) {
				const headers = { 'retry-after': String(error.retryAfter) };
				return Response.json({ error: 'invalid', retryAfter: error.retryAfter }, { status: 401, headers });
			}
			return Response.json({ error: 'invalid' }, { status: 401 });
		}
		if (error instanceof StoreFailure) return new Response(null, { status: 503 });
		throw error;
	}
}
```

- **Never put `reason` in a response body.** `unknownLogin` tells an attacker
  which users exist.
- **`STORE_FAILED` is never a 401 or a 404.** Test for it before anything that
  would read as "no".
- **`VERSION_CONFLICT` is a retry**: read the user again, reapply, write with
  the new `version`.
- **`CREDENTIALS_INVALID`'s `retryAfter`** belongs in the body and a
  `Retry-After` header: the login is throttled, and the right password is
  refused too until then. It says nothing of whether the login exists — an
  unknown one is throttled alike.
- **`MAIL_THROTTLED`'s `retryAfter`** belongs in the body and a `Retry-After`
  header with a 429. Unlike `reason`, it is **safe to show the visitor**: an
  address nobody holds is counted and refused alike, so it reveals nothing
  about accounts. Its message names the call and whether the address or the
  user was counted: `magicLink.request: too many e-mails asked for this
  address — the last one sent still works; use it, or wait for the next window`,
  or `… for this user …`. Tell the visitor to use the last e-mail they received,
  or to wait `retryAfter` seconds.
- **`CODE_INVALID`'s `attemptsLeft`** belongs in the body — the form can say
  how many attempts are left. `0` means the challenge is spent: send the visitor
  back to the password. With `reason: 'throttled'` and `retryAfter` (the user's app-code window, or the account's second-step window at `confirm` and `recover`: the challenge is not spent), wait `retryAfter` seconds: a new challenge does not help.
- **`USER_INVALID`'s `issues`** have the schema's own paths
  (`['address', 'city']`), so a form can show each next to its field.

## No message holds a secret

Not a password, not a hash, not a session token, not a token's hash, not a
challenge, a second factor's code, its secret or a recovery code, and not a connection URI — a
connection string holds a password. Nor a login: a message
reports a shape, never a value, so `LOGIN_TAKEN` carries the login in
`error.login` and not in its message. A message names the
call you wrote (`signIn`, `users.findUser`) so you know where to look.

## For adapter authors

`StoreFailure` and `StoreConflict` are exported **because an adapter throws
them**. An adapter defines no error class of its own, so `instanceof` holds
across the two packages:

```ts
import { StoreConflict, StoreFailure } from '@softistx/janus';

throw new StoreFailure('users.findUser: the store could not answer', { slot: 'users', operation: 'findUser', cause });
throw new StoreConflict('login', 'users.insertUser: the login is taken', { login, userType: 'user' });
throw new StoreConflict('version', 'users.updateUser: the version moved', { expectedVersion: 3, actualVersion: 4 });
```

See [Writing an adapter](adapters.md).

## See also

- [Troubleshooting](../troubleshooting.md) — by the message you see
- [Users](users.md) and [Sessions](sessions.md) — which method rejects with what
- [Social sign-in](social.md) — where the ten social codes come from
