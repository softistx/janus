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
const key = await auth.apiKeys.get(id, { owner: current.user }); // ApiKey | null
await auth.apiKeys.revoke(id, { owner: current.user }); // a request-supplied id
await auth.apiKeys.revokeAll(user); // → how many
```

- `list` answers every key of the user — standing, revoked and lapsed — as
  `ApiKey`s (no hash, no token), with the usual `limit` and `after` cursor. A
  user without keys has an empty page.
- `get(id, { owner })` answers one key as `list` does, or `null` for an
  unknown or malformed id (without reading the store) and, with `owner`, for
  a key of another user. A revoked or lapsed key is answered as it is: `get`
  does not check validity, `authenticate` does. **Pass `owner` whenever the
  id came from a request.** Without it any key is answered: the
  administrator's path, never to be answered to a request without checking
  `userId`. A store failure throws.
- `revoke(id, { owner })` makes a key of **another user** `NOT_FOUND`, the same
  as an unknown or malformed id, so a request cannot tell which keys exist.
  **Always pass `owner` when the id came from a request.** Without it any key
  is revoked: the administrator's path. Revoking a revoked key is not an
  error, and keeps its first `revokedAt`. It sends no `user.apiKeyRevoked` for a
  key already revoked, **for sequential calls**: two concurrent `revoke(id)`
  calls of one key can both send the event.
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

Nothing is renewed: a key's `expiresAt` never moves on use (a service key's only edit is the grace period of a [rotation](#editing-and-rotating-a-service-key), which can only shorten it). `lastUsedAt` is written
at most once per `lastUsedEvery` (default `1h`), so a busy key costs one write
per hour; the principal's `apiKey.lastUsedAt` shows it when this call wrote.

**An outage is not anonymous**: a key store that cannot answer rejects with
`STORE_FAILED`, as the other stores do; answer 503.

A key is **never fresh**. `assertFresh(principal, maxAge)` throws
`STEP_UP_REQUIRED` with `reason: 'apiKey'` for one, whatever its age, and
`apiKeys.create` refuses it likewise: guard sensitive actions with it, and
the key gets a 403 that a step-up cannot clear. Passing `apiKey: true` on an
instance wired without `apiKeys` is a `TypeError`.

## Scopes and a bound object

A key can carry **scopes** (what it may do) and be **bound** to one object
(what it acts for: a workspace, an account), both chosen at creation:

```ts
const { apiKey, token } = await auth.apiKeys.create(current, {
	name: 'Assistant',
	lifetime: '30d',
	scopes: ['tools:read', 'tools:write'],
	bound: { type: 'workspace', id: workspace.id },
});

const principal = await auth.authenticate(request, { apiKey: true });
if (principal?.via === 'apiKey') {
	principal.scopes; // ['tools:read', 'tools:write'], or null for an unscoped key
	principal.bound; // { type: 'workspace', id: '…' }, or null
}
```

- **Janus stores them and hands them back; it never enforces them.** Your
  route checks that the scope it needs is in `principal.scopes` and that
  `principal.bound` is the object the request touches. A key without
  either answers `null` for both, and is stored exactly as before.
- `scopes`: 1 to 32 OAuth scope tokens (printable ASCII without space, `"`
  or `\`), each at most 100 characters; duplicates are dropped, the order
  kept. `bound`: `{ type, id }`, `type` of 1 to 64 characters and `id` of 1 to
  200, with no NUL character or lone surrogate; other properties are dropped.
  Either wrong is `API_KEY_INVALID` (400) with `field: 'scopes'` or `'bound'`,
  and nothing is written.
- **The store must be able to keep them.** Passing `scopes` or `bound` to an
  instance whose key store lacks the optional `bound` capability
  (`listBoundApiKeys` and `revokeBoundApiKeys`) is a `TypeError`, before
  anything is written: a store that silently dropped them would turn a
  restricted key into a full one. `createMemoryApiKeys()` and
  `createMongoApiKeys(db)` have it.

```ts
const page = await auth.apiKeys.listBound({ type: 'workspace', id }, { limit: 20 });
const revoked = await auth.apiKeys.revokeAllBound(user, { type: 'workspace', id }); // → how many
```

- `listBound(object, page?)` answers every key bound to the object — any
  user's, standing, revoked or lapsed — oldest first, with the usual `limit`
  and `after` cursor. An object that is not `{ type, id }` has an empty page.
- `revokeAllBound(user, object)` revokes that user's standing keys bound to the
  object and answers how many: when a member leaves a workspace, say. The
  user's other keys stand.
- Both need the `bound` capability; without it they are a `TypeError`.

To list **one user's** keys of an object, filter `list`:

```ts
const mine = await auth.apiKeys.list(user, { bound: { type: 'workspace', id } });
const unbound = await auth.apiKeys.list(user, { bound: null }); // the user's unbound keys
```

- `bound` absent lists every key; an object lists those bound to it; `null`
  lists the unbound ones. A value that is not `{ type, id }` has an empty
  page. A bad cursor is `INVALID_CURSOR`.
- It needs the `bound` capability (a `TypeError` before any read without it).
  A store with `listUserBoundApiKeys` answers in one read; without it the core
  reads the user's keys 100 at a time and keeps those that match.

## Service keys

A **service key** belongs to an object (an account, a tenant), not to the user
who made it: it has no user, it survives its creator, and it may never expire.
It is for a server calling your API on the object's behalf.

```ts
const auth = janus({
	// …
	apiKeys: {
		store: createMongoApiKeys(db),
		prefix: 'sl_',
		lifetimes: ['30d', '90d', 'never'], // 'never' is the opt-in
		service: {
			// who may make one: asked after the step-up, before anything is written
			authorize: ({ user, owner, scopes }) => isManagerOf(user, owner),
			maxActive: 5, // standing service keys one owner may hold; 10 when absent
			maxGrace: '3d', // the longest `grace` of a rotation; '7d' when absent
		},
	},
});

const { apiKey, token } = await auth.apiKeys.createService(current, {
	name: 'Mailer',
	owner: { type: 'account', id: account.id },
	scopes: ['mail:send'],
	lifetime: 'never', // or one of the configured lifetimes, e.g. '90d'
	details: { domains: ['example.org'] }, // optional, yours, never read by janus
});

const principal = await auth.authenticate(request, { apiKey: true, service: true });
if (principal?.via === 'serviceKey') {
	principal.user; // null: no one
	principal.bound; // { type: 'account', id: '…' }: the owner
	principal.scopes; // ['mail:send']
	principal.apiKey.lastUsedAt; // when it last called
	principal.apiKey.details; // { domains: ['example.org'] }
}

// An exact end instead of a lifetime: a Date after now, never with `lifetime`.
await auth.apiKeys.createService(current, {
	name: 'Partner',
	owner: { type: 'account', id: account.id },
	scopes: ['mail:send'],
	expiresAt: new Date('2027-06-30T00:00:00Z'),
});

await auth.apiKeys.listOwned({ type: 'account', id }); // the owner's service keys, oldest first
await auth.apiKeys.revokeOwned({ type: 'account', id }, apiKey.id);
```

- **Opt-in at both ends.** `createService`, `listOwned` and `revokeOwned` exist
  only when `apiKeys.service` is configured. A service key authenticates only
  to `authenticate(request, { apiKey: true, service: true })`; without
  `service: true` it is anonymous, so a consumer written for user keys never
  meets a principal with no user. `'never'` in `lifetimes` is taken by
  `createService` only: a user's `create` refuses it (`API_KEY_INVALID`,
  `field: 'lifetime'`), as does `createService` when `'never'` is not listed.
- **From the server, with no member: `createServiceAsSystem`.** An operator
  command or a provisioning job has no user and no session. Call
  `auth.apiKeys.createServiceAsSystem({ actor: 'cli:provision' }, input)` with
  the same `input` as `createService`:

  ```ts
  const { apiKey, token } = await auth.apiKeys.createServiceAsSystem(
  	{ actor: 'cli:provision' }, // who is acting, 1 to 200 characters
  	{
  		name: 'Mailer',
  		owner: { type: 'account', id: account.id },
  		scopes: ['mail:send'],
  		lifetime: 'never',
  	},
  );
  ```

  The key is the one `createService` makes (`userId: null`, no creator
  recorded). No fresh session, no user lookup and no session lookup after
  the insert. The input checks (`API_KEY_INVALID`) and `service.maxActive`
  (`API_KEY_LIMIT`, the key a race inserted is revoked again) still hold, and
  every refusal names `apiKeys.createServiceAsSystem`.

  **It is refused until you opt in.** The member `authorize` hook is never
  called for it: it only ever sees users. Add `service.authorizeSystem`, which
  gets `{ actor, owner, scopes }` and answers `true` to allow:

  ```ts
  apiKeys: {
  	service: {
  		authorize: ({ user, owner }) => isManagerOf(user, owner),
  		authorizeSystem: ({ actor, owner }) => isKnownOperator(actor),
  	},
  },
  ```

  With no hook, or a hook answering `false`, the call throws `API_KEY_REFUSED`
  with no `userId`; a hook that throws propagates its error and nothing is
  written. Janus cannot tell who called it: the `actor` is a label for your
  logs, not a proof, so expose the method to trusted server code only, never
  behind a request. It emits no event.
- **An exact expiry.** Give `expiresAt: Date` instead of `lifetime`, not with
  it (both is `API_KEY_INVALID`, `field: 'expiresAt'`; neither on creation is
  `field: 'lifetime'`), for a key that ends at a moment the user picked:
  `createService(current, { name, owner, scopes, expiresAt })`. Janus checks
  only that it is a valid date after now (`API_KEY_INVALID`,
  `field: 'expiresAt'`), and the store writes it as given. It sets no minimum
  or maximum window: your application checks its own before the call.
- **Who may make one.** The same fresh proof as `create` (`STEP_UP_REQUIRED`,
  never from a key principal), for an active user with a verified e-mail, then
  `service.authorize({ user: { id, type }, owner, scopes })`. Answering `false`
  is `API_KEY_REFUSED` (403) and nothing is written. Janus decides nothing
  about owners: your hook checks the user may act for `owner`.
- **It survives its creator.** The key stores `userId: null`: deleting,
  deactivating or removing the creator from the owner changes nothing, and
  `delete(user)`, `revokeAll(user)` and `list(user)` never see it. Revoke it
  with `revokeOwned` (idempotent; `NOT_FOUND` for a key that is another
  owner's, a user's, or unknown).
- **Scopes are required** (1 to 32 tokens, as for `create`), and janus never
  enforces them: your route checks `principal.scopes` and that
  `principal.bound` is the object the request touches.
- `maxActive` counts the owner's standing service keys, a key in its grace
  period after a [rotation](#editing-and-rotating-a-service-key) included;
  past it, `API_KEY_LIMIT` (409). User keys bound to the same owner are not counted
  and not listed by `listOwned` (`listBound` lists both).
- No `user.apiKeyCreated` event, since no user holds the key; a service key,
  never-expiring or dated, is never in `expiring` and gets no expiry notice. `details` is a plain
  JSON object of at most 4000 characters once serialised.
- **Stores.** Needs the `bound` capability, and a store that keeps `userId` and
  `expiresAt` as `null` and `details`. `createMemoryApiKeys()`,
  `createMongoApiKeys(db)` and `createDrizzleApiKeys()` do; Drizzle needs
  `user_id` and `expires_at` nullable and a `details` `jsonb` column on
  `api_keys` (see its README). A custom store passes the `service` cases of the
  exported conformance specs.

### Editing and rotating a service key

```ts
const owner = { type: 'account', id: account.id };

// Rename it, change its scopes or its details; the token and its expiry stay.
const edited = await auth.apiKeys.updateOwned(current, owner, apiKey.id, {
	name: 'Mailer (EU)',
	scopes: ['mail:send', 'mail:read'],
	details: { domains: ['example.org'] },
});

// Replace it: a new key, the old token living on for one more hour.
const { apiKey: next, token: nextToken, previous } = await auth.apiKeys.rotateOwned(
	current,
	owner,
	apiKey.id,
	{ lifetime: '90d', grace: '1h' },
);

// Replace it and keep its end: with neither `lifetime` nor `expiresAt` the new
// key expires when the old one would have (an exact date to the millisecond).
await auth.apiKeys.rotateOwned(current, owner, next.id, { grace: '1h' });

// Or give the new key an exact end, instead of a lifetime.
await auth.apiKeys.rotateOwned(current, owner, next.id, {
	expiresAt: new Date('2027-06-30T00:00:00Z'),
});

// Edit and replace in one call: the overrides go on the new key only.
await auth.apiKeys.rotateOwned(current, owner, next.id, {
	lifetime: '90d',
	grace: 0, // revoke the old key at once
	name: 'Mailer v3',
	scopes: ['mail:send'],
});
```

- **`updateOwned(current, owner, id, { name?, scopes?, details? })`** returns the
  edited key. Only the fields given change, each checked as `createService`
  checks it; an empty edit returns the key unwritten. It asks for the same fresh
  proof and `service.authorize` as `createService`, with the scopes the key
  would hold afterwards. The token never changes.
- **`rotateOwned(current, owner, id, { lifetime?, expiresAt?, grace?, name?, scopes?, details? })`**
  inserts a new key (a new token, with a `lifetime` or an exact `expiresAt` as
  for `createService`, `'never'` only when listed; never both) and then ends
  the old one. With neither, the new key ends when the old one would have: an
  exact expiry is kept to the millisecond, a never-expiring key stays so. A
  `lifetime` still counts from now. A never-expiring old key kept this way
  needs `'never'` in `lifetimes`: otherwise `API_KEY_INVALID`
  (`field: 'lifetime'`, "give a lifetime or an expiresAt"). `name`, `scopes` and
  `details` default to the old key's and, when given, apply to the new key only:
  the old key keeps its settings until its grace ends. Checks and authorization
  are those of `updateOwned`, all before anything is written, so "save and
  regenerate" is one call with no half-done state. It answers
  `{ apiKey, token, previous }`; show `token` once.
- **`grace`** is `0` (or absent: revoke the old key at once) or a duration such
  as `'1h'` of at most `service.maxGrace` (`'7d'` when absent):
  `API_KEY_INVALID`, `field: 'grace'` for anything else or a longer one. The old
  key then ends at the earlier of its own `expiresAt` and now plus `grace`,
  gets `replacedBy` set to the new key's id and `expiryNotifiedAt` set (no
  expiry notice for a key already replaced), and authenticates until then. A
  rotation never extends a key.
- **`maxActive`.** A key in its grace period still counts against the owner's
  limit, since its token works, as does the new key; only the key being
  rotated is left out of the count, so an owner at the limit can still rotate,
  unless keys in grace fill it. Live tokens therefore stay at most `maxActive` plus one, and
  rotating in a loop stops at `API_KEY_LIMIT` once the keys in grace fill
  the limit; they count no more when their grace ends. `maxGrace` bounds how
  long that takes.
- **Refusals.** `API_KEY_NOT_STANDING` (409) for a key that is revoked, lapsed
  or already replaced; `NOT_FOUND` for one that is another owner's, a user's or
  unknown. Of two concurrent rotations of one key, one wins and the other's new
  key is revoked again: the store writes `replacedBy` once. If the claim write
  fails and the old key cannot be read back, or shows another claim, the write's
  own error is thrown and the new key is revoked. Two rare cases follow. (a) The
  write had landed and the read-back failed: the new key is revoked, and the old
  key stays replaced by that revoked key until its grace ends; the owner then
  creates a new key. (b) That revoke fails too: the new key stays standing with
  a token nobody holds, and `JANUS_API_KEY_REVOKE_FAILED` is warned, as for
  `createService`; find it with `listOwned` and revoke it with `revokeOwned`.
- **Stores** need the optional `updateApiKey` capability, beside `bound`; a store
  without it makes both calls a `TypeError`. The memory, mongo and drizzle
  stores have it (drizzle: a nullable `replaced_by` column, see its migration
  guide). A custom store passes the `update` cases of the conformance specs.
- User keys are not edited or rotated this way yet.

- **Pages can come back short.** `listBound`, `listOwned` and `expiring` may answer fewer items than `limit`, even none, with a `nextCursor`: follow `nextCursor` until it is `null`.

## Expiry notices

To warn a user before a key lapses, sweep the keys that expire soon and claim
each one before sending:

```ts
let after: string | null = null;
do {
	const page = await auth.apiKeys.expiring({ within: '7d', limit: 100, after });
	for (const key of page.items) {
		// true for the one sweep that claimed it: send then.
		if (await auth.apiKeys.markExpiryNotified(key.id)) await notify(key);
	}
	after = page.nextCursor;
} while (after !== null);
```

- `expiring({ within, limit?, after? })` answers the standing keys (not
  revoked, not lapsed) whose `expiresAt` falls within `within` from now and
  that were not marked yet, oldest first. `within` is a duration (`'7d'`, or
  milliseconds); a wrong one is a `TypeError`.
- `markExpiryNotified(id)` records `expiryNotifiedAt` once. It answers `true`
  for the call that wrote it and `false` when the key was already marked, so
  of two sweeps running at once only one sends. An unknown or malformed id is
  `NOT_FOUND`. `apiKey.expiryNotifiedAt` shows it in a list.
- Both need the optional `expiryNotice` capability of the key store
  (`listExpiringApiKeys` and `markApiKeyExpiryNotified`); without it they are a
  `TypeError`.

## What else ends a key

| Event | Keys |
| --- | --- |
| `resetPassword.confirm` | Revoked, unless `revokeOnPasswordReset: false` — whoever had the old password may have made keys with it. Always revoked when the link proved the e-mail for the first time. Each ending (sessions, keys, links) runs whatever the others do, and the first store failure is thrown after all were tried |
| First proof of an e-mail (`magicLink.confirm`, `signInCode.confirm`, `verifyEmail.confirm(token, { firstProof: true })`, `verifyEmail.proveFirst`) | Revoked, whatever `revokeOnPasswordReset` says — whoever signed up with the address and a password may have made keys, and the holder of the inbox did not |
| `changePassword`, `signOutEverywhere` | Left: the user is still who they were |
| `delete(user)` | Deleted with the user |
| `collectExpired()` | Lapsed keys are deleted, when the key store implements `deleteExpiredApiKeys` |

## Events

Two [user events](events.md) report a key's life to `janus({ events })`, and
to webhooks:

| `type` | Sent by | `count` |
| --- | --- | --- |
| `user.apiKeyCreated` | `create`, once the key is stored | none |
| `user.apiKeyRevoked` | `revoke`, `revokeAll`, `revokeAllBound`, and the password reset and first proof above when they revoke keys | the keys the call revoked |

```ts
const auth = janus({
	// …
	events(event) {
		if (event.type === 'user.apiKeyRevoked') {
			audit(event.userId, `${event.count} API key(s) revoked`);
		}
	},
});
```

- **One event per call**: a bulk revoke sends one `user.apiKeyRevoked` with
  its `count`, not one per key. A call that revokes nothing sends none: a key
  already revoked, a user with no standing key, an object with no bound key.
- **The event names the user (`userId`, `userType`) and nothing of the key**:
  no id, no secret, no name. Read the keys with `apiKeys.list(event.userId)`.
- **`count` stays in the process**: a webhook posts the user alone.
- **`delete(user)` sends `user.deleted`**, not a revoke event: its keys are
  deleted with the user.

There is no e-mail notice when a key is created: listen to `user.apiKeyCreated` to send your own.

## Types

`ApiKey` (a key without its hash, with a `hint`, and `scopes`, `bound` and
`expiryNotifiedAt`, each `null` when unset), `CreatedApiKey`
(`{ apiKey, token }`), `CreateApiKeyInput`, `ApiKeyBound` (`{ type, id }`),
`ApiKeyPage` (`{ limit?, after? }`; `expiring` takes `{ within } & ApiKeyPage`),
`ApiKeyListOptions` (`ApiKeyPage & { bound? }`, what `list` takes), `CreateServiceKeyInput` and `RotateServiceKeyInput` (unions: `CreateServiceKeyBase` or `RotateServiceKeyBase` & `{ lifetime }` or `{ expiresAt }`; extend the bases, not the unions), `ServiceKeysApi`, `ServiceKeyAuthenticated` (what `authenticate` answers to `{ service: true }` for a service key: `via: 'serviceKey'`, `user: null`, `scopes`, `bound`), `ApiKeysApi`, `ApiKeysConfig`, and for
the principal of a request, `Principal<U> = Authenticated<U> | KeyAuthenticated<U>`,
told apart by `via` (`'session'` or `'apiKey'`; a key's has `session: null`,
and `scopes` and `bound`). `apiKeys`
is a reserved name: a user type cannot be called that.
