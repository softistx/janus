# Passkeys: second factor, or first

A passkey is a WebAuthn credential kept by the user's device, password manager
or security key. In Janus it is a **second factor beside TOTP, never instead
of it**: a user may register a passkey only while their TOTP is active.
Optionally (`firstFactor: true`, which needs no `secondFactor` at all) it is the **first factor** too, for a
passwordless sign-in: see [below](#passkey-as-the-first-factor). Registering and managing passkeys, then answering a sign-in's second factor
and a step-up with one, are on this page.

Install the verifier beside the core, from npmjs: `bun add @softistx/janus-passkeys`
(see the [core's install section](../../README.md#install)).

The core does no WebAuthn. It makes and spends the challenge, checks the user
and the session, and stores the credential; a `PasskeyVerifier` reads the
browser's JSON. `@softistx/janus-passkeys` is one, on `@simplewebauthn/server`;
the port is documented in the [README](../../README.md#api).

## Wiring

```ts
import { simpleWebAuthnVerifier } from '@softistx/janus-passkeys';

const auth = janus({
	user,
	password: { login: 'email' },
	store,                                  // needs the passkeys slot: createMemoryStores(), or an adapter's
	hasher,
	secondFactor: { issuer: 'Clinic', keys },  // optional with firstFactor: true
	passkeys: {
		rpId: 'example.com',
		rpName: 'Clinic',
		origins: ['https://app.example.com'],
		verifier: simpleWebAuthnVerifier(),
	},
});
```

| Option | Default | |
| --- | --- | --- |
| `rpId` | required | The domain credentials are scoped to: a lowercase host (`example.com`), no scheme, port or path. Changing it strands every registered passkey |
| `rpName` | required | The name the browser shows when it asks |
| `origins` | required, at least one | The origins a response may come from. Each is `https` (or `http://localhost`, `http://<name>.localhost` such as `http://tenant.app.localhost`, or `http://127.0.0.1`, on any port, for development; no other `http` host) and on `rpId`: the same host or a subdomain |
| `relatedOrigins` | none | Origins on **another host** than `rpId` (a second domain), accepted beside `origins` by registration and sign-in. Each is `https` (or the same local dev hosts as `origins`), with no path, on any host. See [Related origins](#related-origins) |
| `legacyRpIds` | none | Relying parties of credentials imported from another instance, `{ rpId, origins, relatedOrigins? }`, accepted for a first-factor sign-in only. See [Passkeys registered under another rpId](#passkeys-registered-under-another-rpid-merging-instances) |
| `verifier` | required | A `PasskeyVerifier` |
| `userVerification` | `'preferred'` | `'required'` asks the authenticator to verify the user (PIN, biometrics) and the core refuses any response, at registration, sign-in or step-up, whose verifier reports `userVerified: false`; at sign-in and step-up the refusal counts as a wrong code (a spent attempt); `'discouraged'` does not |
| `freshWithin` | `'10m'` | How recently the session must have proved who it is to `register` or `remove` |
| `firstFactor` | `false` | `true` makes a passkey a first factor: [sign in with one alone](#passkey-as-the-first-factor), and [step up](#stepping-up-with-a-passkey) without a TOTP. `secondFactor` is then optional: configure it for a TOTP, or for a passkey step-up (its keys derive the challenge) |
| `maxPerUser` | `10` | The passkeys one user may hold: a positive integer. `register` refuses the next with `PASSKEY_LIMIT` (409, `maxActive` carries the cap) |

### Related origins

A passkey is scoped to `rpId`, and `origins` only takes `rpId` or its
subdomains. To accept ceremonies from a page on **another domain** (a
customer's own domain, a second brand), list it in `relatedOrigins`
(WebAuthn Level 3 related origin requests):

```ts
passkeys: {
	rpId: 'example.com',
	rpName: 'Clinic',
	origins: ['https://app.example.com'],
	relatedOrigins: ['https://portal.customer.org'], // any host, https, no path
	verifier: simpleWebAuthnVerifier(),
},
```

The entries skip the on-`rpId` check, are validated as well-formed secure
origins (a path or a non-`https` origin is refused at wiring), and are added to
the origins the verifier accepts for registration and sign-in. `origins` keeps
its strict rule.

**Your application must also serve `/.well-known/webauthn`** on the `rpId` host
(`https://example.com/.well-known/webauthn`), a JSON document listing the same
origins: `{ "origins": ["https://portal.customer.org"] }`. The browser reads it
before it lets the other domain use `rpId`; janus does not serve it. Browsers
cap the number of distinct registrable domains in that document (five labels in
current implementations).

`tokens: { passkeyRegistration }` is how long a registration's challenge waits
(`'5m'` by default).

**The types refuse the configuration** without `secondFactor` (unless `firstFactor: true`) and over a store
whose type has no `passkeys` slot, on the `passkeys` key. A store typed as
`JanusStores`, where the slot is optional, passes the types and is refused at
wiring with a `TypeError` naming the slot; so is every option the types cannot
see (an `rpId` with a scheme, an origin off `rpId`, a verifier missing a method).

The calls below exist on a user type's API (`auth.passkeys` with one type,
`auth.staff.passkeys` with several).

## Registering

Registration is two calls: the options the browser needs, then what it answered.

```ts
// 1. The user asks to add a passkey.
const { options, challenge, expiresAt } = await auth.passkeys.registrationOptions(user);
// Send `options` to the page: navigator.credentials.create({ publicKey: options }).
// Keep `challenge` with the user (page state, a short-lived cookie).

// 2. The page sends the credential back.
const current = await auth.authenticate(request);
const passkey = await auth.passkeys.register(current, {
	challenge,
	response,               // what navigator.credentials.create() resolved to, as JSON, as received
	name: 'Laptop',         // the user's, 1 to 100 characters once trimmed
});
```

`registrationOptions` refuses a user whose TOTP is not active with
`SECOND_FACTOR_NOT_ENROLLED` (only with `firstFactor` off), and an inactive one with `USER_INACTIVE`. It
makes a challenge (32 random bytes, base64url), stores only its hash for
`tokens.passkeyRegistration`, and asks the verifier for the options with the
user's existing credentials excluded, so one authenticator is not registered
twice. The user handle is derived from the user's id, never the e-mail.

`register` takes the session (`Authenticated`, from `authenticate`), because
it is **fresh**: a session that proved who it is more than `freshWithin` ago
is `STEP_UP_REQUIRED`, and the usual [step-up](step-up.md) fixes it. Then, in this order:

1. the name is checked (`PASSKEY_INVALID`, `field: 'name'`) — **nothing is
   spent** for a bad name;
2. the user's passkeys are counted: at `maxPerUser`, `PASSKEY_LIMIT`, **nothing
   spent**;
3. the challenge is spent, once: unknown, used and lapsed are
   `TOKEN_UNKNOWN`, `TOKEN_SPENT` and `TOKEN_EXPIRED`; another user's challenge is
   unknown — **and spent**: the token is consumed before its owner is compared,
   so a challenge presented by the wrong user is burnt (fail closed), never
   left usable;
4. the user must still have an active TOTP;
5. the verifier checks the response. One that does not verify is
   `PASSKEY_INVALID` with `reason`, **and the challenge stays spent** — ask for
   new options. An unexpected failure of the verifier propagates as thrown;
6. the passkey is inserted. A credential already registered, by this user or
   another, is `PASSKEY_TAKEN`; nothing is written over it;
7. the TOTP is checked again: if a `secondFactor.disable` landed meanwhile,
   the passkey just inserted is deleted and the call is
   `SECOND_FACTOR_NOT_ENROLLED`, with no event. If an `update` moved the
   e-mail meanwhile, the passkey is deleted and the call is `EMAIL_UNVERIFIED`,
   with no event. So is a passkey whose user's e-mail or verification date is
   no longer what the call checked at its start (the e-mail was moved and
   proved again between the check and the insert, so the first proof's wipe
   ran before the insert). That fails closed: a `changeEmail.confirm`, or a
   `verifyEmail` re-proof of the same address, landing in that instant
   withdraws a legitimate passkey too, and the user registers again. The
   count is read again too:
   two registrations racing at `maxPerUser - 1` can both see the user over the
   cap, and then **both** withdraw with `PASSKEY_LIMIT` (fail closed; the
   user registers again);
8. `user.passkeyAdded` is emitted, carrying `passkey: { credentialId, name }`.

## Passkeys registered under another rpId (merging instances)

When you merge the users of several janus instances into one whose `rpId` is
the parent domain, the passkeys registered earlier keep the `rpId` (a
subdomain) and the WebAuthn user handle they were created with: a browser will
only offer them on their own origin. List those relying parties with
`legacyRpIds` and import each credential with its `rpId` and `userHandle`:

```ts
passkeys: {
	rpId: 'example',
	origins: ['https://example'],
	firstFactor: true,
	legacyRpIds: [
		{ rpId: 'a.example', origins: ['https://a.example'] }, // relatedOrigins? as above
	],
	verifier,
},
```

```ts
await stores.passkeys.insertPasskey({
	...record, // credentialId, userId (the account's), publicKey, counter, …
	rpId: 'a.example',
	userHandle: 'dTE', // base64url, exactly as the old instance gave the browser
});
```

What it does, and what it never does:

- A legacy credential **signs in** (first factor) only: `signInOptions({ rpId: 'a.example' })`
  issues the challenge for that relying party, and the response must come from
  one of **that entry's** origins, carry the hash of `a.example`, and report the
  stored `userHandle`. Anything else is the one `CREDENTIALS_INVALID` /
  `reason: 'passkey'` answer. `signInOptions()` without an rpId is the
  instance's, and its challenge refuses a legacy credential (no downgrade, no
  cross-use).
- `signInOptions({ rpId })` refuses (`PASSKEY_INVALID`, `reason: 'rpId'`) an rpId
  that is neither the instance's nor a configured legacy one.
- A legacy credential is **never** used for registration (always the instance
  rpId), step-up or the second factor, and it is left out of those allow lists.
- `relatedOrigins` of a legacy entry apply to that entry only; they never widen
  the instance's origins, and the reverse.
- **Sunset**: remove the entry (or the whole list) and every credential of that
  rpId is refused; nothing else changes. The records stay until the user removes them.
- Counters and clone detection apply per record, as for any passkey.
- `passkeys.list` shows `rpId` on a legacy passkey and leaves it out on the others.
- A record without `rpId`/`userHandle` behaves exactly as before. An imported
  record without `userHandle` is expected to carry the handle derived from its
  `userId` (`base64url(utf8(userId))`).
- `legacyRpIds` is validated at wiring: a lowercase host per entry, not the
  instance's, no duplicates, origins on that entry's rpId (or `relatedOrigins`).

## Listing, renaming and removing

```ts
const passkeys = await auth.passkeys.list(user);   // oldest first; [] for none
await auth.passkeys.rename(user, credentialId, 'Work laptop'); // true | false
await auth.passkeys.remove(current, credentialId);              // true | false
```

A `Passkey` carries `credentialId`, `userId`, `name`, `transports`, `aaguid`,
`backupEligible`, `backedUp`, `createdAt` and `lastUsedAt`. **It never carries the public key or the counter.**
`rename` and `remove` answer `false` for a passkey that is not the user's or not there, and
change nothing — a request-supplied credential id tells nothing about whose it is.
`remove` is fresh, like `register`, and emits `user.passkeyRemoved` when it
deleted one. Deleting a user deletes their passkeys, and so does
**disabling their TOTP**: a passkey only stands beside an active TOTP, so
`secondFactor.disable` (and a first proof that removes an active TOTP) deletes
them all and emits one `user.passkeyRemoved` for each passkey it deleted. A
final sweep deletes whatever a registration inserted in the meantime, with no
event.

## Signing in with a passkey

`signIn` (and every first proof that ends at a second factor: a sign-in code, a
link, `signInProven`, social) answers `SecondFactorRequired`. It now says what
can answer it:

```ts
const result = await auth.signIn({ email, password });
if (result.status === 'secondFactor') {
	result.challenge;       // keep it with the visitor, as before
	result.methods;         // ['totp'] | ['totp', 'passkey']
	result.passkeyOptions;  // present exactly when methods has 'passkey'
}
```

`methods` is always there and always has `'totp'`; `'passkey'` and
`passkeyOptions` appear when `janus()` was given `passkeys` and the user holds
at least one. Existing callers that ignore them keep working. The page hands
`passkeyOptions` to `navigator.credentials.get({ publicKey })` and sends the
result back:

```ts
const signedIn = await auth.secondFactor.confirmPasskey(challenge, assertion, { device }); // signedIn.method === 'passkey'
```

- **Re-reading the options** (`secondFactor.passkeyOptions(challenge)`): a
  front end that keeps the challenge in a cookie cannot also keep
  `passkeyOptions` there (a 4 KB cookie, and the options grow with the user's
  passkeys). It calls `auth.secondFactor.passkeyOptions(challenge)` on the next
  request: it **reads** the challenge, counting no attempt and spending
  nothing, and answers the same options `signIn` did, so the assertion built on
  them confirms through `confirmPasskey`. An unknown, spent or lapsed challenge
  is `TOKEN_UNKNOWN`, `TOKEN_SPENT` or `TOKEN_EXPIRED`; a user with no passkey
  (or whose second factor was removed) is `SECOND_FACTOR_NOT_ENROLLED`; an
  inactive user is `USER_INACTIVE`. It needs the tokens store's optional
  `findToken` (the memory, MongoDB, Drizzle and Redis stores have it) and is
  `UNSUPPORTED` without it.

  ```ts
  const options = await auth.secondFactor.passkeyOptions(challenge); // from the cookie
  // hand `options` to navigator.credentials.get({ publicKey }), then:
  await auth.secondFactor.confirmPasskey(challenge, assertion);
  ```

- **The WebAuthn challenge is derived, not stored**: an HMAC (SHA-256, base64url)
  of the sign-in token's secret, with a key derived from the sealing keys for
  this purpose alone. A step-up derives with another purpose, so an assertion
  made for one never answers the other. Rotating the sealing keys between
  `signIn` and the assertion refuses that one assertion.
- **The attempts are the challenge's five**, shared with `confirm` and
  `recover`: a TOTP guess and a passkey assertion draw on the same count.
  Anything the visitor can cause — a response that does not verify, a credential
  that is unknown or another user's, a counter regression, a malformed body — is
  `CODE_INVALID` with `attemptsLeft`; the fifth spends the challenge. An
  unknown, spent or lapsed challenge is `TOKEN_UNKNOWN`, `TOKEN_SPENT`,
  `TOKEN_EXPIRED`; a user whose TOTP was disabled meanwhile is
  `SECOND_FACTOR_NOT_ENROLLED`.
- **The session** opens as after `confirm`: the sign-in count restarts, and a
  `device` given again handles `newDevice` and `user.newDeviceSignedIn`.
  The user record is not written (a passkey leaves the TOTP's `lastStep` alone).
- **The counter** follows one rule. A stored counter of `0`, or a received `0`,
  is always accepted (an authenticator without a counter; a received `0` after
  a counted history never lowers the stored one). A counter that did not move
  forward (`new <= stored`, both non-zero) is refused as above **and** emits
  `user.passkeyCloneSuspected` with `passkey: { credentialId, name }`; the
  passkey stays active, so a user is not locked out by a false alarm. The
  event fires **once per refused assertion**, with no deduplication: debounce
  it in your listener before notifying the user. Your
  listener decides: a notice, an alert, `passkeys.remove`. A verifier that
  reports `counterRegression` itself is treated the same way.
- **On success** the passkey's `counter`, `backedUp` and `lastUsedAt` are
  written, conditionally on the counter read: of two assertions on one counter,
  only one passes.

## Passkey as the first factor

`signInOptions({ rpId })` asks for a legacy relying party; see [Passkeys registered under another rpId](#passkeys-registered-under-another-rpid-merging-instances).

With `passkeys: { ..., firstFactor: true }` a
passkey signs the user in alone. What changes:

- `secondFactor` becomes optional. Its sealing keys seal the TOTP secret and
  its recovery codes, so an application with passkeys only configures neither:
  `janus({ …, passkeys: { …, firstFactor: true } })`. The `auth.passkeys` API
  is then on the type as well. Add `secondFactor` later to offer a TOTP too.
- `registrationOptions` and `register` no longer need an active TOTP, and ask a
  **discoverable** credential (`residentKey` and `userVerification` required)
  through the verifier's optional `discoverable` input; `@softistx/janus-passkeys`
  supports it, a verifier written before it registers credentials that cannot sign in.
- `update` refuses to move the e-mail of a user who holds a passkey
  (`EMAIL_CHANGE_NEEDS_PROOF`, nothing written): the new address would be
  unproved and its first proof would remove every passkey. Use `changeEmail`,
  which proves the new address.
- Disabling a TOTP keeps the passkeys (and the sweep on activation is skipped).
  `proveFirstEmail` still removes all of them.
- **A type with an e-mail registers a passkey only once the e-mail is
  verified** (`EMAIL_UNVERIFIED` otherwise), beside a TOTP or as a first
  factor. The first proof of the e-mail removes every passkey, so one
  registered before it would vanish unannounced; and a passkey that signs in
  alone must never belong to somebody who squatted an address: a password reset
  or an e-mail proof by the real owner would not remove it. A reset replaces the
  password and revokes the sessions; it leaves the owner's own passkeys, so
  remove them (`passkeys.remove`) when an account is recovered after a
  compromise.
- Turning `firstFactor` on later makes the passkeys registered beside a TOTP
  first factors too, but only those the authenticator made discoverable (they
  were registered with `residentKey: 'preferred'`); the others must be
  registered again. An unverified address still loses passkeys stored before registration required a verified e-mail, at its first proof.
- The assertion must carry the **user handle** (the discoverable credential's
  `userHandle`); a missing or different one is refused.
- `signInOptions` and `signIn` are on the type only when `firstFactor: true` is
  written as a literal in the config; with a `boolean` variable they are absent
  from the type and refuse at run time.
- With a literal `firstFactor: true`, the whole `auth.passkeys` surface
  (registration, list, rename, remove, sign-in) is typed whatever the type's
  login, including a passwordless type with no password.

```ts
// Anonymous: nothing says who the visitor is yet.
const { options, challenge, expiresAt } = await auth.passkeys.signInOptions();
// options -> navigator.credentials.get({ publicKey }); keep `challenge` with the visitor.

const { user, session, token } = await auth.passkeys.signIn(challenge, response, { device });
```

A policy that must refuse some users (an e-mail domain that signs in through
SSO) goes in `guard`, which runs once the assertion verified and before the
passkey's use is recorded or any session opens, so a refusal leaves no token
and no cookie to revoke:

```ts
await auth.passkeys.signIn(challenge, response, {
	guard: (user) => {
		if (String(user.email).endsWith('@acme-sso.example.com')) {
			throw new Error('Use SSO'); // thrown as it is; nothing was opened
		}
	},
});
```

```ts
interface PasskeySignInChallenge {
	options: Record<string, unknown>; // for navigator.credentials.get
	challenge: string;                // base64url, single use
	expiresAt: Date;
}
signInOptions(): Promise<PasskeySignInChallenge>;
signIn(challenge: string, response: unknown, options?: PasskeySignInOptions): Promise<SignedIn<User>>;
```

`signIn` answers like a password sign-in (`session.authenticatedAt` is now, the
new-device report runs) and asks no TOTP code. It requires user verification.
The challenge reuses the `tokens.passkeyRegistration` lifetime and is spent on
the first try: a failed attempt needs a new `signInOptions`.

| Throws | When |
| --- | --- |
| `CredentialError` `CREDENTIALS_INVALID`, `reason: 'passkey'` | The assertion was refused: unknown credential, malformed response, a user handle that does not match, or a verification failure (origin, `rpId`, challenge, user not verified). One answer, so the response tells nothing |
| `TokenError` `TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED` | The challenge is missing, unknown, spent, lapsed, or a registration's |
| `UserError` `USER_INACTIVE`, `EMAIL_UNVERIFIED` | The user is inactive, or has an unverified e-mail when `requireVerifiedEmail` is set; checked only once the assertion verified |
| `UserError` `EMAIL_UNVERIFIED` | `registrationOptions` or `register` while the account's e-mail is not proved, whatever `requireVerifiedEmail` says: verify the e-mail first |
| `TypeError` naming `passkeys.firstFactor` | Called with `firstFactor` off; nothing is spent |

A counter regression is refused the same way and emits
`user.passkeyCloneSuspected`.

A Hono route:

```ts
import { CredentialError, TokenError } from '@softistx/janus';

app.get('/passkey/sign-in', async (c) => c.json(await auth.passkeys.signInOptions()));
app.post('/passkey/sign-in', async (c) => {
	const { challenge, response } = await c.req.json();
	try {
		const { token } = await auth.passkeys.signIn(challenge, response);
		return c.json({ token });
	} catch (error) {
		if (error instanceof CredentialError || error instanceof TokenError) return c.json({ error: 'invalid' }, 401);
		throw error;
	}
});
```

`signInOptions` is anonymous and stores a token per call: rate-limit it where requests enter.

## Counter policy

A stored or received counter of `0` is always accepted. Otherwise a counter that
did not move forward is refused and emits `user.passkeyCloneSuspected`; the
passkey stays active, and the stored counter is never lowered (it is the
maximum seen). Details in [signing in](#signing-in-with-a-passkey); see also the
[Traps](#traps).

## Stepping up with a passkey

```ts
const issued = await auth.stepUp.request(user, { via: 'passkey' });
// { via: 'passkey', challenge, options, expiresAt, user } — nothing is sent
// `options` → navigator.credentials.get({ publicKey }); keep `challenge`
const session = await auth.stepUp.confirmPasskey(request, issued.challenge, assertion);
```

It mirrors the other kinds: one live step-up per user, a session that is not
the challenge's user's is `TOKEN_UNKNOWN`, and the session presented is
stamped (`authenticatedAt` moves). Its token is marked as a passkey's: a code
sent to `stepUp.confirm` for it, or an assertion sent to `confirmPasskey` for an
app's or e-mailed challenge, is `TOKEN_UNKNOWN`. `stepUp.request(user)` without `via` is
unchanged — the app's code for a user with a second factor, an e-mailed code
otherwise. A user with no passkey is refused with `SECOND_FACTOR_NOT_ENROLLED`,
and so is a user with no active TOTP unless `passkeys.firstFactor` is on: a
passkey stays a second factor beside a TOTP by default (disabling the TOTP
removes the passkeys, so they never outlive the recovery path). With
`firstFactor: true` a passkey-only user steps up, and the assertion must carry
**user verification** (the options ask for `required`, and an assertion with
`userVerified: false` is `CODE_INVALID`), since the passkey is then the whole
proof. `secondFactor` keys must still be configured, as they derive the
challenge.
The challenge's five attempts and the counter rule are the sign-in's; the
per-user window the app's codes share is not applied to assertions, which
cannot be guessed. Like every step-up it exists on types with an e-mail.

Types: the request answers `StepUpByPasskey`; `stepUp.request(user, { via })`
and `stepUp.confirmPasskey` are the `StepUpPasskeyApi` addition, and
`secondFactor.confirmPasskey` and `secondFactor.passkeyOptions` are `PasskeySignInApi`'s; `methods` is a list of
`SecondFactorMethod` (`'totp' | 'passkey'`). They exist only when `janus()` is given
`passkeys`; without the block they are absent from the type, and a JavaScript
caller gets a `TypeError` naming `passkeys` before any attempt is counted.

## The store slot

Passkeys live in an optional fifth store slot, `passkeys`. Bring one:

| You use | The slot comes from |
| --- | --- |
| `createMemoryStores()` | Already there, for specs and local runs |
| `@softistx/janus-mongo` | `createMongoStores(db)` (typed with `passkeys` present, so it needs no cast); run `syncMongoAdapter(db)` first so the `passkeys` collection and its unique `credentialId` index exist |
| `@softistx/janus-drizzle` | Add `passkeys` to `defineJanusTables()` and migrate ([to 0.16](https://github.com/softistx/janus/blob/develop/packages/janus-drizzle/docs/guide/migrations.md#to-016-passkeys-and-the-passkeyregistration-kind)) |
| `@softistx/janus-kit` | Wires whichever adapter you chose; it refuses to start on MongoDB until the collection exists |

An adapter of your own implements the slot and runs the `passkeys` group of
`describeJanusStores` from `@softistx/janus/conformance`.

## Mails and events

`janus()` sends nothing. It emits `user.passkeyAdded` and `user.passkeyRemoved`
(each with `passkey: { credentialId, name }`) and `user.passkeyCloneSuspected`.
[`@softistx/janus-mail`](https://github.com/softistx/janus/blob/develop/packages/janus-mail/docs/guide/sending.md#passkeyaddedto-added-and-passkeyremovedto-removed)
has `passkeyAdded` and `passkeyRemoved` notices for the first two; the clone
alarm has no mail, so route it in your listener. Removing a user's TOTP emits
one `passkeyRemoved` per passkey, so debounce on `event.userId` if you mail.

## Over HTTP and GraphQL

- [`passkeyRoutes(auth)`](https://github.com/softistx/janus/blob/develop/packages/janus-hono/docs/guide/routes.md#passkeys) of `@softistx/janus-hono`: the routes for all of the above.
- [`passkeyResolvers`](https://github.com/softistx/janus/blob/develop/packages/janus-graphql/docs/guide/passkeys.md) of `@softistx/janus-graphql`: the SDL and resolvers.

## Testing with a fake verifier

The core never depends on the WebAuthn library, so a spec needs no browser:

```ts
const verifier: PasskeyVerifier = {
	async registrationOptions(input) { return { challenge: input.challenge }; },
	async verifyRegistration({ response, expectedChallenge }) {
		const { challenge, credentialId } = response as { challenge: string; credentialId: string };
		if (challenge !== expectedChallenge) return { ok: false, reason: 'challenge' };
		return { ok: true, credentialId, publicKey: 'key', counter: 0, transports: ['internal'], aaguid: '', backupEligible: true, backedUp: false };
	},
	async authenticationOptions({ challenge }) { return { challenge }; },
	async verifyAuthentication({ response, expectedChallenge, credential }) {
		const { id, challenge, counter } = response as { id: string; challenge: string; counter: number };
		if (id !== credential.credentialId || challenge !== expectedChallenge) return { ok: false, reason: 'challenge' };
		return { ok: true, credentialId: id, counter, backedUp: false, userVerified: true };
	},
};

const { challenge } = await auth.passkeys.registrationOptions(user);
await auth.passkeys.register(current, { challenge, response: { challenge, credentialId: 'c1' }, name: 'Test' });

// Sign-in: answer with the challenge of passkeyOptions.
const result = await auth.signIn({ email, password });
if (result.status === 'secondFactor' && result.passkeyOptions) {
	const assertion = { id: 'c1', challenge: String(result.passkeyOptions.challenge), counter: 1 };
	await auth.secondFactor.confirmPasskey(result.challenge, assertion);
}
```

## Traps

- **Disabling TOTP removes every passkey, unless `firstFactor` is on** (then they stay: they still sign the user in). A first proof of an e-mail (`proveFirstEmail`) removes all of them either way. Warn the user before they do.
- **Credential ids are scoped per store**: each `janus()` instance or partition has its own, so a passkey of one is unknown to another.
- **One attempt per registration challenge.** A response that does not verify spends it. A sign-in or
  step-up challenge takes five, shared with the app's codes.
- **A counter regression refuses, it does not disable.** Handle `user.passkeyCloneSuspected`.
- **`rpId` is forever.** Credentials are scoped to it by the browser. To move users under another rpId, keep the old one in `legacyRpIds` ([above](#passkeys-registered-under-another-rpid-merging-instances)) until the passkeys are re-registered.

Related: [the second factor](second-factor.md), [step-up](step-up.md), [user events](events.md), [errors](errors.md).
