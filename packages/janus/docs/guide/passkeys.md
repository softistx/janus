# Passkeys as a second factor

A passkey is a WebAuthn credential kept by the user's device, password manager
or security key. In Janus it is a **second factor beside TOTP, never instead
of it**: a user may register a passkey only while their TOTP is active.
Registering and managing passkeys is on this page; answering a sign-in or a
step-up with one comes in a later release.

**`@softistx/janus-passkeys` is not published yet**: it ships with the passkeys
release; until then write a `PasskeyVerifier` of your own or use a fake (below).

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
	secondFactor: { issuer: 'Clinic', keys },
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
| `origins` | required, at least one | The origins a response may come from. Each is `https` (or `http://localhost`) and on `rpId`: the same host or a subdomain |
| `verifier` | required | A `PasskeyVerifier` |
| `userVerification` | `'preferred'` | `'required'` asks the authenticator to verify the user (PIN, biometrics); `'discouraged'` does not |
| `freshWithin` | `'10m'` | How recently the session must have proved who it is to `register` or `remove` |
| `maxPerUser` | `10` | The passkeys one user may hold: a positive integer. `register` refuses the next with `PASSKEY_LIMIT` (409, `maxActive` carries the cap) |

`tokens: { passkeyRegistration }` is how long a registration's challenge waits
(`'5m'` by default).

**The types refuse the configuration** without `secondFactor` and over a store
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
`SECOND_FACTOR_NOT_ENROLLED`, and an inactive one with `USER_INACTIVE`. It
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
   `SECOND_FACTOR_NOT_ENROLLED`, with no event. The count is read again too:
   two registrations racing at `maxPerUser - 1` can both see the user over the
   cap, and then **both** withdraw with `PASSKEY_LIMIT` (fail closed; the
   user registers again);
8. `user.passkeyAdded` is emitted, carrying `passkey: { credentialId, name }`.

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
	async authenticationOptions() { throw new Error('later'); },
	async verifyAuthentication() { throw new Error('later'); },
};

const { challenge } = await auth.passkeys.registrationOptions(user);
await auth.passkeys.register(current, { challenge, response: { challenge, credentialId: 'c1' }, name: 'Test' });
```

## Traps

- **Disabling TOTP removes every passkey.** Warn the user before they do.
- **One attempt per challenge.** A response that does not verify spends it.
- **`rpId` is forever.** Credentials are scoped to it by the browser.

Related: [the second factor](second-factor.md), [step-up](step-up.md), [user events](events.md), [errors](errors.md).
