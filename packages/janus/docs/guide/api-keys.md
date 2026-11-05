# API keys

Personal keys that a user creates for their own scripts, and that act as that
user. `janus({ apiKeys })` adds `auth.apiKeys` to the instance: **create**,
**list**, **revoke**, **revokeAll**. Without the block there is no
`auth.apiKeys` — not at run time, and not in the type.

## Wiring

```ts
import { createMemoryApiKeys, janus } from '@softistx/janus';

const auth = janus({
	user: User,
	password: { login: 'email' },
	store, // users, sessions, tokens
	hasher,
	apiKeys: {
		store: createMemoryApiKeys(), // or an adapter's
		prefix: 'sl_',
		lifetimes: ['30d', '90d', '365d'],
	},
});
```

| Option | Default | Meaning |
| --- | --- | --- |
| `store` | required | An [`ApiKeyStore`](adapters.md). A port of its own, **not** a slot of `store`: the three identity stores are unchanged |
| `prefix` | required | The start of every token, so a leaked key can be recognised and scanned for. Lowercase letters and digits, starting with a letter, at most 16 characters, ending in `_` |
| `lifetimes` | required | The lifetimes a key may be created with, each at least `'1d'`. **No default and no unlimited key**: every key expires, and the user picks one of these |
| `maxActive` | `10` | Standing keys one user may hold, 1 to 100 |
| `freshWithin` | `'10m'` | How recently the session must have proved who it is to create a key |
| `lastUsedEvery` | `'1h'` | At most one write of `lastUsedAt` per key and per this span (used when keys are accepted) |
| `types` | every type | The user types that may hold keys |
| `revokeOnPasswordReset` | `true` | `resetPassword.confirm` revokes every key of the user. `false` leaves them |

A wrong value is a `TypeError` naming it, at wiring: `janus: apiKeys.prefix …`,
`janus: apiKeys.lifetimes: "12h" is under one day …`, `janus: apiKeys.store: the
API key store has no method …`. `lifetime` in `create` is typed as the
lifetimes you listed.

## Creating a key

```ts
const current = await auth.authenticate(request);
if (current === null) return new Response(null, { status: 401 });

const { apiKey, token } = await auth.apiKeys.create(current, {
	name: 'CI deploy',
	lifetime: '90d',
});
// token: 'sl_0192ab…_…' — show it to the user now. Only its hash is stored.
```

- **The token is shown once.** It is `${prefix}${id}_${secret}`: the key's id
  (a UUIDv7 without hyphens) and 256 bits of secret. The store holds
  `sha256(secret)`, so a dump of it cannot be replayed, and a lost token is a
  new key. `apiKey.hint` (`sl_0192ab…`) is what a list shows.
- **Behind a fresh proof.** `current.session.authenticatedAt` must be less than
  `freshWithin` old, else `STEP_UP_REQUIRED`: ask for a [step-up](step-up.md),
  then try again. The password and the session are checked again once the key is stored: a
  password written since this session proved who it is (a reset, a
  `changePassword`), or a session that no longer stands (a reset or a first
  proof of the e-mail ended it), revokes the new key and answers
  `STEP_UP_REQUIRED` — sign
  in again or confirm a step-up.
- **A key never creates a key.** A principal that came in by an API key is
  refused with `STEP_UP_REQUIRED` and `reason: 'apiKey'` — there is no
  step-up for it to do.
- **The e-mail must be verified.** A user with an address that was never proved is
  refused with `EMAIL_UNVERIFIED` (403) and nothing is written: a key outlives
  the session that made it, and an address someone signed up with is not yet
  theirs. A user type with no e-mail (a username login) has nothing to squat and is not
  asked. There is no option to allow it; verify the address first
  ([`verifyEmail`](email-flows.md)).
- The user is read again: `USER_INACTIVE` for an inactive one, `NOT_FOUND` for a
  user who is gone or of a type `types` leaves out.
- `name` is trimmed and must be 1 to 100 characters, with no NUL character or
  lone surrogate (no store can keep one); `lifetime` must be one
  of `lifetimes`. Either wrong is `API_KEY_INVALID` (400) with `field: 'name'`
  or `'lifetime'`, and nothing is written.
- **At most `maxActive` standing keys** (not revoked, not lapsed). A user at
  the limit is refused with `API_KEY_LIMIT` (409, carrying `maxActive`) before
  anything is written. The key is then inserted and the user's keys counted
  again, which guards the race: two creations at the limit both count the
  other and are both refused (their keys are revoked again) rather than one
  too many accepted. A store failure after the insert revokes the new key
  before the error reaches you, so no key stands that nobody holds — unless
  the revoke fails too, which is reported with `process.emitWarning` (code
  `JANUS_API_KEY_REVOKE_FAILED`) while the first failure is the one thrown.

## Listing and revoking

```ts
const page = await auth.apiKeys.list(user, { limit: 20 }); // oldest first
await auth.apiKeys.revoke(id, { owner: current.user }); // a request-supplied id
await auth.apiKeys.revokeAll(user); // → how many
```

- `list` answers every key of the user — standing, revoked and lapsed — as
  `ApiKey`s (no hash, no token), with the usual `limit` and `after` cursor. A
  user without keys has an empty page.
- `revoke(id, { owner })` makes a key of **another user** `NOT_FOUND`, the same
  as an unknown or malformed id, so a request cannot tell which keys exist.
  **Always pass `owner` when the id came from a request.** Without it any key
  is revoked: the administrator's path. Revoking a revoked key is not an
  error, and keeps its first `revokedAt`.
- `revokeAll(user)` revokes every standing key and answers how many.

## Accepting a key

Keys are **opt-in per call**. Without `apiKey: true`, a key-shaped bearer
answers `null` (anonymous), so a route written for sessions never accepts one:

```ts
// A route for scripts: a session or a key.
const principal = await auth.authenticate(request, { apiKey: true });
if (principal === null) return new Response(null, { status: 401 });

if (principal.via === 'apiKey') {
	principal.apiKey.id; // limit by key; principal.session is null
} else {
	principal.session.expiresAt; // a session, as before
}

// A route for people only: a key answers null here.
const person = await auth.authenticate(request);
```

With `apiKey: true`, a token shaped like a key (`prefix`, 32 hex characters,
`_`, 43 base64url characters) is looked up **before** any session. It
authenticates when all of these hold, and answers `null` otherwise:

- the key exists and the SHA-256 of the presented secret equals the stored
  hash (compared in constant time);
- it is not revoked, and `expiresAt` is after now;
- its user exists, is active, is of an allowed type (`apiKeys.types`) and of
  `options.type` when given.

**A key is accepted only from `Authorization: Bearer`.** A key-shaped token in
the session cookie or in `X-Session-Token` answers `null`, with `apiKey: true`
too: a cookie is sent by a browser without being asked, and a key is not meant
to live there. A session token keeps all three routes.

A token that merely starts with the prefix but is not shaped like a key goes
to the session path. As for sessions, the first credential present wins.

Nothing is renewed: a key's `expiresAt` never moves. `lastUsedAt` is written
at most once per `lastUsedEvery` (default `1h`), so a busy key costs one write
per hour; the principal's `apiKey.lastUsedAt` shows it when this call wrote.

**An outage is not anonymous**: a key store that cannot answer rejects with
`STORE_FAILED`, as the other stores do; answer 503.

A key is **never fresh**. `assertFresh(principal, maxAge)` throws
`STEP_UP_REQUIRED` with `reason: 'apiKey'` for one, whatever its age, and
`apiKeys.create` refuses it likewise: guard sensitive actions with it, and
the key gets a 403 that a step-up cannot clear. Passing `apiKey: true` on an
instance wired without `apiKeys` is a `TypeError`.

## What else ends a key

| Event | Keys |
| --- | --- |
| `resetPassword.confirm` | Revoked, unless `revokeOnPasswordReset: false` — whoever had the old password may have made keys with it. Always revoked when the link proved the e-mail for the first time. Each ending (sessions, keys, links) runs whatever the others do, and the first store failure is thrown after all were tried |
| First proof of an e-mail (`magicLink.confirm`, `signInCode.confirm`, `verifyEmail.confirm(token, { firstProof: true })`, `verifyEmail.proveFirst`) | Revoked, whatever `revokeOnPasswordReset` says — whoever signed up with the address and a password may have made keys, and the holder of the inbox did not |
| `changePassword`, `signOutEverywhere` | Left: the user is still who they were |
| `delete(user)` | Deleted with the user |
| `collectExpired()` | Lapsed keys are deleted, when the key store implements `deleteExpiredApiKeys` |

There is no e-mail notice when a key is created.

## Types

`ApiKey` (a key without its hash, with a `hint`), `CreatedApiKey`
(`{ apiKey, token }`), `ApiKeysApi`, `ApiKeysConfig`, and for the principal of
a request, `Principal<U> = Authenticated<U> | KeyAuthenticated<U>`, told apart
by `via` (`'session'` or `'apiKey'`; a key's has `session: null`). `apiKeys`
is a reserved name: a user type cannot be called that.
