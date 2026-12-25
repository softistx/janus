# @softistx/janus

Identities and permissions as an **embeddable** TypeScript library: your
process, your database, behind a port you can implement. Use **identities**
alone, **permissions** alone, or both — see [Three ways to use it](#three-ways-to-use-it).

```ts
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';

const auth = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

const { user, token } = await auth.signUp({ email, name, password });
const current = await auth.authenticate(request); // { user, session, token, renewed } | null (a key-shaped bearer: null)
```

> **0.x.** A minor version may still change the surface; the changelog says how.

## Install

Public on npmjs:

```sh
bun add @softistx/janus
```

**Migrating from `@nxgt/janus*`:** these packages were published on npm under
`@nxgt/janus*`. Swap each name for its `@softistx/janus*` twin in
`package.json` and in your imports.

No runtime dependency. `typescript` (6 or 7) is a required peer. Your tsconfig resolves as a
bundler does (`"moduleResolution": "bundler"`, which Bun and every bundler
use): the declarations import without extensions, so `nodenext` is not
supported.

## Subpaths

| Import | What it holds |
| --- | --- |
| `@softistx/janus` | **Identities**: `janus()`, the identity stores' port and its in-memory reference (`createMemoryStores`), the hashers, the user events (`UserEvent`, `UserEventListener`, `UserEventType`), the `PasskeyVerifier` port a WebAuthn library implements and its types (`PasskeyRelyingParty`, `PasskeyRegistration`, `PasskeyAssertion`, `PasskeyRefusal`, `PasskeyRefusalReason`). And the **shared vocabulary**: errors, subjects and the tuple notation, ids, pagination, time, the `background` runner |
| `@softistx/janus/permissions` | **Permissions**: `defineModel`, `fromField`, `when`, `permissions()` — `can`, `list`, `grant`, `revoke`, `replace` — the relation store's port and its in-memory reference (`createMemoryRelations`) |
| `@softistx/janus/testing` | **For your tests**: `totpCode(secret, at?)`, the code an authenticator app shows for a base32 secret |
| `@softistx/janus/conformance` | **For adapters**: the suites a store runs — `describeJanusStores` (with the optional `socialLinks` and `passkeys` groups), `describeRelationStores`, `describeApiKeyStores` — their cases as data, and the reference harnesses |

A subpath appears in `exports` only once it exports something you should call:
a published entry point is a promise.

## Three ways to use it

Janus has two sides. **Identities** answers *who is this?* — users, their
logins and passwords, codes and links sent by e-mail, a TOTP second factor, sessions, one-time tokens. **Permissions** answers *may
they?* — a model, the tuples stored against it, and `can`. Each side is usable
alone, and neither loads the other's code: a spec reads the import graph of
each entry point and fails if one reaches into the other.

**Identities only** — users, logins, passwords, sessions, one-time tokens:

```ts
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';

const auth = janus({
	user: z.object({ email: z.email() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});
```

**Permissions only** — your users live elsewhere; name their types as the
subjects:

```ts
import {
	createMemoryRelations,
	defineModel,
	permissions,
} from '@softistx/janus/permissions';

const access = permissions({
	model: defineModel({
		subjects: ['user'],
		types: {
			document: {
				related: { owners: ['user'], viewers: ['user'] },
				permits: { view: ['owners', 'viewers'] },
			},
		},
	}),
	store: createMemoryRelations(),
});

await access.grant({ type: 'document', id: 'd1' }, 'viewers', { type: 'user', id: 'u1' });
await access.can({ type: 'user', id: 'u1' }, 'view', { type: 'document', id: 'd1' }); // true
```

**Both** — the user types become the subjects, and deleting a user deletes
every tuple naming them:

```ts
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';
import {
	createMemoryRelations,
	defineModel,
	permissions,
} from '@softistx/janus/permissions';

const relations = createMemoryRelations();

const auth = janus({
	user: z.object({ email: z.email() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	relations,
	hasher: scryptHasher(),
});

const access = permissions({
	model: defineModel({
		subjects: auth.types,
		types: {
			document: {
				related: { owners: ['user'] },
				permits: { view: ['owners'] },
			},
		},
	}),
	store: relations,
});
```

The words used throughout — side, subject, tuple, identity stores, relation
store, adapter — are defined once, in
[the shared vocabulary](docs/guide/vocabulary.md#words).

## The one rule

**An absence is `null`. A failure throws.**

Everything else in this package is downstream of that sentence. A store that
cannot answer — a refused connection, a timeout, a primary stepping down, a bug
in the adapter — **throws**, and a caller answers 503. Mapping that to a 404, to
`null` or to `false` turns an outage into a silent lockout: every user is told
they do not exist. That has been measured twice in this organisation,
two days apart, which is why it is a term of the port here rather than a note in
the documentation.

## API

### Errors

```ts
import { JanusError, StoreFailure, NotFoundError, type JanusErrorCode } from '@softistx/janus';

async function signIn(email: string, password: string): Promise<Response> {
	try {
		const { token } = await auth.signIn({ email, password });
		return Response.json({ token });
	} catch (error) {
		if (error instanceof JanusError && error.code === 'CREDENTIALS_INVALID') {
			return new Response(null, { status: 401 });
		}
		throw error; // STORE_FAILED included: that is your 503, never a 401
	}
}
```

`JanusError` is the base of everything thrown at call time. It extends `Error`,
so no consumer has to order their `catch` blocks. `code` is a union of thirty-four
string literals, so a `switch` over it is exhaustive and adding a code breaks the
compilation of callers that exhaust it. `statusOf(code)` answers the status
below, as `JanusErrorStatus` — a union of the ten literals, which a
framework's own status type accepts:

```ts
import { JanusError, statusOf } from '@softistx/janus';

if (error instanceof JanusError) {
	return Response.json({ code: error.code }, { status: statusOf(error.code) }); // STORE_FAILED → 503
}
```

| Code | Answer it deserves |
| --- | --- |
| `STORE_FAILED` | **503.** Never a negative answer |
| `NOT_FOUND` | 404 |
| `LOGIN_TAKEN`, `VERSION_CONFLICT` | 409 |
| `EMAIL_CHANGE_NEEDS_PROOF` | 409 — `update` would move the e-mail of a user who holds a second factor (active or waiting) or a passkey: nothing is written. Use `changeEmail`, which proves the new address and keeps them. `userId`, `userType` |
| `PHONE_CHANGE_NEEDS_PROOF` | 409 — a phone number that needs proving first (`changePhone` proves it from the account): `update` would set or move the phone of a user who holds a factor or a passkey, a factor or passkey would be enrolled beside an unproved number, or `phoneCode.confirm` was given a code for an unproved number on an account whose e-mail is proved (the number is detached). `userId`, `userType` ([guide](docs/guide/phone-code.md#a-factor-a-passkey-and-an-unproved-number)) |
| `USER_INVALID` | 400, field by field from `issues` |
| `AVATAR_ID_INVALID` | 400 — the id given to `avatar.set` is not a non-empty string of at most 512 characters that every store can keep |
| `PASSWORD_TOO_SHORT`, `HASH_UNSUPPORTED` | 400 |
| `CREDENTIALS_INVALID` | 401 — one code for an unknown login, no password, a wrong one, a login throttled for too many, and a passkey sign-in that was not accepted (`reason: 'passkey'`, for your logs); `retryAfter`, when set, belongs in the body and a `Retry-After` header |
| `CODE_INVALID` | 401 — a one-time code that does not match: a second factor's, or one sent by e-mail; `attemptsLeft` from either `confirm` belongs in the body, and `retryAfter` when `reason` is `'throttled'` (the user's app-code window, or the account's second-step window, is spent: wait, a new challenge does not help) |
| `SECOND_FACTOR_NOT_ENROLLED`, `SECOND_FACTOR_ACTIVE` | 409 — the factor is not in the state the call needs |
| `USER_INACTIVE` | 403 |
| `EMAIL_UNVERIFIED` | 403 — the right password on an address never verified, on a type with `password.requireVerifiedEmail`; no session was opened. Also `secondFactor.enroll` / `activate` and `passkeys.registrationOptions` / `register` for a user of a type that holds an e-mail never verified: nothing is written. The password case is told only to somebody who knows the password. Also a social sign-up whose provider does not vouch for the e-mail: nobody is created |
| `MAIL_THROTTLED` | 429 — too many e-mails asked for one address or one user in the window; `retryAfter` belongs in the body and a `Retry-After` header. Tell the visitor to use the last e-mail they received (it still works) or to wait. Safe to show: it reveals nothing about accounts |
| `STEP_UP_REQUIRED` | 403 — the session proved who it is too long ago for this action: ask for a step-up, then send the request again. With `reason: 'apiKey'` the caller is an API key, which is never fresh: a step-up does not help |
| `TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED`, `TOKEN_STALE` | 400 |
| `INVALID_CURSOR` | 400 |
| `CURSOR_FILTER_MISMATCH` | 400 |
| `UNSUPPORTED` | 501 — a wiring mistake, and the message names the store to change |
| `PERMISSION_DEPTH` | 500 — a permission check or list walked past `maxDepth`; not a denial |
| `API_KEY_REFUSED` | 403 — `apiKeys.createService`, `updateOwned` or `rotateOwned` was refused by `apiKeys.service.authorize`, or `createServiceAsSystem` by `authorizeSystem` (or has none) |
| `API_KEY_NOT_STANDING` | 409 — `apiKeys.updateOwned` or `rotateOwned` on a service key that is revoked, lapsed or already replaced; show the owner's current keys |
| `API_KEY_LIMIT` | 409 — the user (or, for service keys, the owner) holds `maxActive` API keys; `maxActive` belongs in the body, and they revoke one first |
| `API_KEY_INVALID` | 400 — a key's name, a system `actor` (`field: 'actor'`), lifetime or exact expiry (`expiresAt` past, not a Date, or given with a `lifetime`), scopes, details, bound object or rotation grace is refused; `field` says which |
| `INVITATION_INVALID` | 400 — a code that names no pending invitation (one code for unknown, malformed, accepted, revoked and lapsed, told apart by `reason`), or an invitation field that cannot be kept (`field`) |
| `INVITATION_LIMIT` | 409 — the scope holds `maxPending` invitations; `maxActive` belongs in the body |
| `INVITATION_NOT_PENDING` | 409 — `resend` or `revoke` on an invitation that is accepted or revoked |
| `INVITATION_REFUSED` | 403 — `invitations.beforeAccept` refused the acceptance, or `acceptAs` got a user who does not hold the invited address, verified; nothing was written and the invitation stays pending |
| `INVITATION_PENDING` | 409 — a store refused a write that would make a second pending invitation for a scope and address, a concurrent `issue` won the place first; `issue` retries only while the place frees up or the invitation it replaces moved, and of concurrent issues exactly one wins and the others throw `INVITATION_PENDING` |
| `PASSWORD_REQUIRED` | 400 — `invitations.accept` needs a password (a new user, or an e-mail never proved) and got none; the invitation stays pending |
| `PASSKEY_INVALID` | 400 — a passkey registration's response does not verify (`reason` is for your logs) or its name is refused (`field: 'name'`) |
| `PASSKEY_TAKEN` | 409 — the credential is already registered |
| `PASSKEY_LIMIT` | 409 — the user holds `passkeys.maxPerUser` passkeys; `maxActive` carries the cap |
| `FLOW_EXPIRED`, `FLOW_MISMATCH`, `FLOW_PURPOSE_MISMATCH`, `RETURN_TO_INVALID` | 400 — a social flow that lapsed or was spent; a callback that is not the cookie's flow, a link flow started before the user's e-mail was proved, or a sign-in whose link was removed while it ran (also an older instance reading the six-part cookie of a flow started with `stepUp` during a rolling deploy); a flow of the other kind than the `purpose` (`'signIn'` or `'link'`) passed to `social.complete`; a `returnTo` that leaves the site. Start again |
| `PROVIDER_ERROR` | 502 — the social provider failed, refused or was unreachable; `reason` (`denied`, `refused`, `unreachable`) is for your logs, never a body |
| `MAGIC_LINK_DISABLED` | 404 — `magicLink.request`, `prepare` or `confirm` with `magicLink: { enabled: false }`; refused before any store access |
| `SOCIAL_PROVIDER_UNKNOWN` | 404 — a provider the user type does not configure; `provider` |
| `SOCIAL_STEP_UP_UNMET` | 403 — a social flow asked for a `stepUp` and the identity does not prove it (or the provider no longer supports it); the flow is spent. `provider`, `returnTo`; `reason` (`acr`, `authTime`) for your logs only |
| `SIGN_UP_DISABLED` | 403 — nobody holds the social account's e-mail and the type has no `social.signUp` |
| `EMAIL_NOT_VERIFIED_FOR_LINK`, `SOCIAL_ACCOUNT_TAKEN`, `LAST_SIGN_IN_METHOD` | 409 — an e-mail match that either side does not vouch for; an account linked to another user; an unlink that would leave no way in. `provider` |

Each code has its class, all exported: `StoreFailure`, `StoreConflict` (`on:
'login' | 'version'`), `NotFoundError`, `UserInvalidError`, `AvatarIdInvalidError`, `CredentialError`,
`UserInactiveError`, `EmailChangeNeedsProofError` (`EMAIL_CHANGE_NEEDS_PROOF`), `PhoneChangeNeedsProofError` (`PHONE_CHANGE_NEEDS_PROOF`), `StepUpRequiredError`, `MailThrottledError`, `MagicLinkDisabledError` (`MAGIC_LINK_DISABLED`), `TokenError` (the `TOKEN_*` codes and `CODE_INVALID`),
`SecondFactorError`, `InvalidCursorError`, `CursorFilterMismatchError`, `UnsupportedError`,
`PermissionDepthError`, `ApiKeyLimitError`, `ApiKeyInvalidError`, `PasskeyError` (`PASSKEY_INVALID`, `PASSKEY_TAKEN`), `PasskeyLimitError` (`PASSKEY_LIMIT`) and `SocialError` (the ten social codes). `StoreFailure` and `StoreConflict` are exported
**because an adapter throws them**. An adapter defines no error class of its own, so `instanceof` holds
across the two packages.

**No message ever holds a secret** — not a password, not a hash, not a session
token, not a token's hash, not a challenge, a code or a TOTP secret, and not a
connection URI, because a connection string
holds a password. Nor a login: a message reports a shape, never a value, so
`LOGIN_TAKEN` names the login in `error.login`, not in its message.

A refusal that can only come from how you wired the library — a lifespan that is
not a duration, a store missing a method — throws a bare `TypeError` instead. No
request handler should ever answer one, so no handler needs to tell it apart.

### Subjects

```ts
import { type Subject, subjectOf, setOf, formatTuple, parseTuple, isSubjectSet } from '@softistx/janus';

subjectOf(user);                        // { type: 'staff', id: '…' }: the user IS the subject
setOf(user, 'managers');                // { type: 'staff', id: '…', relation: 'managers' }: everyone who manages them
formatTuple({
  object: { type: 'record', id: 'r1' },
  relation: 'members',
  subject: { type: 'team', id: 't2', relation: 'members' },
});
// 'team:t1#members@team:t2#members'
parseTuple('team:t1#members@staff:u1'); // the RelationTuple back
```

`formatEntity`, `formatSubject` and `parseSubject` do the same for one part,
and `isSubjectSet` tells `{ type, id, relation }` from `{ type, id }` by
shape alone: pass a user through `subjectOf` first, so a field named
`relation` does not read as a set. `isSetOf` answers whether `setOf` made a
value — what `can()` and `grant()` read on a user type. The types are
`Entity`, `SubjectSet`, `Subject` (either), `SetOf` (what `setOf` answers) and
`RelationTuple`.

A user passed as it is, is that user, even with a field named `relation`:
**`setOf` is the one way to write a set on a user type** the model also
declares as an object type — `grant(note, 'readers', setOf(bob, 'managers'))`.
On an object type, `{ type, id, relation }` written out is a set too.
`parseSubject` and `parseTuple` answer a set as `setOf` makes it — frozen, and
marked — so compare a parsed set with `setOf(…)` or through `formatSubject`,
not with a plain `{ type, id, relation }`.

In Ory, the equality between a Kratos identity id and Keto's `subject_id` is a
comment and a convention, restated in three repositories and enforced nowhere.
Here it is a type and a one-line function — and that shared vocabulary is the
reason identities and permissions are one package rather than two.

**Subjects are typed**, unlike Keto's: `{ type, id }` for one entity, and
`{ type, id, relation }` for a subject set. One application has patients and
staff, and an object can hold a relation too, so a bare id does not say who.
`type` is the same word as a user's own.

### Ids

```ts
import { type Id, mintId, isId, mintedAt } from '@softistx/janus';

const id: Id = mintId(); // '0199…': a UUIDv7
isId(id);                // true — and false for anything this package could not have minted
mintedAt(id);            // a Date, to the millisecond
```

UUIDv7, **minted by the core and not by the store**. Ids sort in creation order
as strings, so the pagination cursor *is* the last id: one index, and the
ordering is already total. `insertUser` becomes idempotent under retry, and
every adapter reports the same shape. The price, stated plainly: an adapter
cannot reuse an existing numeric primary key.

### Pagination and time

```ts
import { fixedClock, parseDuration } from '@softistx/janus';

let cursor: string | null = null;
do {
	const page = await auth.list({ after: cursor, limit: 100 }); // CursorPage<User>
	cursor = page.nextCursor;
} while (cursor);

const clock = fixedClock(Date.UTC(2026, 0, 1)); // .now(), .sleep(ms), .advance(ms), .set(at)
parseDuration('8h', 'session.lifespan');        // 28800000
```

The types are `CursorPage<T>`, `Clock` and `Duration` (`'15m'`, `'8h'`, `'7d'`,
or milliseconds). `DEFAULT_PAGE_SIZE` (20), `MAX_PAGE_SIZE` (100), `pageLimit` and
`invalidCursor` are what an adapter uses to page the way the core does;
`systemClock` is the default `Clock`. A `Clock` may also have an optional
`sleep(ms)`. Only one thing waits through it: the padding of a refused
password sign-in (see
[passwords](docs/guide/passwords.md#what-never-happens)). Without `sleep` that
wait is a real timer; `fixedClock.sleep` advances the clock instead of waiting,
so a spec sees exact durations. The padding assumes a clock that moves in
real time. A frozen clock, a `fixedClock()` that nothing advances included,
measures 0 ms for a real hasher's verify: it never waits, but each stale-hash
refusal still runs one extra real verify, because a 0 ms sample is dropped and
measured again. In a spec, give the hasher a stub that advances the clock.

`CursorPage` has `items` and `nextCursor`, and **no `total`**: a count over a
cursor-paged collection is a second query whose answer is stale by the time you
read it. Where you do show a total, ask for it apart: `auth.count()`, or
`auth.count({ emailPrefix: 'ad' })` beside `auth.list({ emailPrefix: 'ad' })`
(a case-insensitive, index-backed e-mail prefix; see
[users](docs/guide/users.md#searching-by-e-mail-prefix)), and `namePrefix` the
same way for the display name
([users](docs/guide/users.md#searching-by-display-name)). `search` finds each typed word anywhere inside the login or the name, in any order
([users](docs/guide/users.md#searching-inside-words)). `nextCursor` is `string | null` with no `undefined`, so `while (cursor)`
is the loop. A page may come back short, even empty, with a `nextCursor`: follow it until it is `null`.

`fixedClock` is **shipped, not test-only** — testing session expiry needs it, and
so do your own tests.

### Background work — `background`

```ts
import { background } from '@softistx/janus';

const jobs = background(); // background(log) to log elsewhere than console.error

// Anti-enumeration: answer first, send the mail after, the same time either way.
const user = await auth.findByEmail(email);
if (user) jobs.run('reset mail', () => sendResetMail(user));
const response = new Response(null, { status: 202 });

// In a spec: wait for the mail before reading the outbox.
await jobs.settled();
```

`run(name, task)` starts the task on a later microtask and never throws: a
failure is logged as `reset mail failed in the background: Error: …`.
`settled()` resolves once nothing runs, tasks started meanwhile included. See
[the guide](docs/guide/vocabulary.md#background-work).

### Identities — `janus()`

```ts
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';

// One user type
const auth = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

await auth.signUp({ email, name, password });      // { status: 'signedIn', user, session, token }
await auth.signIn({ email, password });            // { status: 'signedIn', user, session, token }
await auth.authenticate(request);                  // { user, session, token, renewed } | null (a key-shaped bearer: null)
await auth.signOut(request);
await auth.verifyEmail.send(user);                 // { token, email, expiresAt } — sending it is yours
await auth.verifyEmail.confirm(token);             // several types: also at the root, see Confirming a link at the root
await auth.verifyEmail.confirm(token, { user: session.user }); // bound to the signed-in user (see Traps): another's link is TOKEN_UNKNOWN, not spent
await auth.verifyEmail.confirm(token, { firstProof: true }); // the link is a first proof: drops a squatter's password and factor
await auth.verifyEmail.proveFirst(user);           // privileged: FirstProof — { user, proved }; drops a squatter's password and factor
await auth.setEmailVerified(user, true);           // an admin vouches for the address: the flag alone, credentials and sessions kept
// { token, email, expiresAt } — email is the NEW address; gate it behind a fresh sign-in
await auth.changeEmail.send(user, newEmail);
await auth.changeEmail.confirm(token); // the user, moved to the new address and verified
await auth.changeEmail.confirm(token, { user: session.user }); // bound to the signed-in user: another's link is TOKEN_UNKNOWN, not spent
await auth.resetPassword.request(email);           // … | null
await auth.resetPassword.confirm(token, newPassword); // several types: also at the root, see Confirming a link at the root
await auth.resetPassword.inspect(token);             // the user's id or null, the link not spent; confirm(…, { beforeConfirm }) can abort
await auth.signInCode.request(email);              // { code, challenge, email, expiresAt, user } | null — with signUp, user is null for nobody
await auth.signInCode.confirm(challenge, code);    // { status: 'signedIn', user, session, token }
await auth.phoneCode.request(phone);               // a type with `phone`: { code, challenge, phone, expiresAt, user } | null — sending it is yours
await auth.phoneCode.confirm(challenge, code);     // { status: 'signedIn', user, session, token } — user.phoneVerified is true
await auth.magicLink.request(email);               // { token, email, expiresAt, user } | null
await auth.magicLink.confirm(token);               // { status: 'signedIn', user, session, token }
await auth.magicLink.prepare(email);               // counted, nobody looked up: { send() } — and signInCode, resetPassword
await auth.findByEmail(email);                     // User | null — server-side only, counts nothing; every type with an e-mail
await auth.revokeEmailSignIns(email);              // spends the address's unspent sign-in codes and magic links, account or not
await auth.findOrCreate(key, () => input);         // { user, created } — by login (e-mail without a password); input() only when nobody holds the key
await auth.signInProven(user.id);                  // privileged: after a proof YOUR server verified — { status: 'signedIn', … }
await auth.stepUp.request(user);                   // { via: 'email', code, challenge, email, expiresAt, user }
await auth.stepUp.confirm(request, challenge, code); // the request's session, authenticatedAt: now

// Several user types
const clinic = janus({
	users: {
		patient: { schema: Patient, password: { login: 'email' } },
		staff: {
			schema: Staff,
			password: { login: 'username' },
			session: { lifespan: '8h', renewAfter: false },
		},
	},
	store,
	hasher,
});

await clinic.staff.signIn({ username, password });
const current = await clinic.authenticate(request);
if (current?.user.type === 'staff') current.user.service; // narrowed by type
await clinic.authenticate(request, { type: 'staff' });  // a patient's session → null

// Several users by id, in one query: a 100-row staff list, one round trip
const members = await clinic.staff.findMany(rows.map((row) => row.staffId));
const byId = new Map(members.map((member) => [member.id, member]));
const shown = rows.map((row) => ({ ...row, active: byId.get(row.staffId)?.active ?? false }));
```

To type a wrapper or a port over these operations, use the exported `PasswordApi` and `ResetPasswordApi` types: see the [passwords guide](docs/guide/passwords.md#naming-the-types-of-the-password-operations).

`janus()` assembles **synchronously and with no I/O**: it checks that every
store answers every method of the port, and connects to nothing. Everything
else reaches the store and is asynchronous.

- **A user is your schema's fields, at the top level**, plus what `janus` sets:
  `id`, `type`, `emailVerified`, `active`, `hasPassword`, `hasSecondFactor`,
  `avatar`, `version`, `createdAt`, `updatedAt`. A schema declaring one of those, or a `password`, is
  refused at compile time. The password hash never reaches a user.
  `avatar` is `{ id, updatedAt } | null`: janus keeps only the opaque `id` your
  application chose, and the image itself lives in your own storage; write it
  with [`avatar.set`](#avatars--avatar).
- **Schemas** are any [Standard Schema](https://standardschema.dev) — Zod 4,
  Valibot, ArkType. There is no validation peer. The output must be JSON, and a
  schema producing a `Date` is refused at compile time.
- **Several user types** live in one instance: `auth.patient.*`, `auth.staff.*`,
  and one `authenticate` whose answer is a union narrowed by `user.type`. A
  login is unique **per type**: the same e-mail may hold a patient user and a
  staff user.
- **`password.login`** names a top-level, required string field. A typo is a
  compile error on `login`, and the message lists the fields you could have
  meant. It is normalised with `'lowercaseTrim'` unless you say otherwise.
- **`email`** defaults to the field named `email`. A type without one has no
  `findByEmail`, no `revokeEmailSignIns`, no `verifyEmail`, no
  `resetPassword`, no `signInCode`, no `magicLink` and no `changeEmail` — they are absent from its type, not
  failing at run time. Changing the e-mail with `update` sets `emailVerified`
  back to `false` — and refuses with `EMAIL_CHANGE_NEEDS_PROOF` for a user who
  holds a second factor or a passkey; to move a user to an address they have proved, use
  [`changeEmail`](#changing-an-e-mail--changeemail).
- **Per type**: `create`, `find` (or `null`), `findMany`, `get` (or
  `NOT_FOUND`), `list`, `update(user, patch)` — merged over the stored fields,
  then validated whole — `setActive`, `delete` and `signInProven` (below);
  with an e-mail, `findByEmail` and `revokeEmailSignIns` (below), password or
  not; with a password,
  `signUp`, `signIn`, `findByLogin`, `setPassword` and `changePassword`.
  Every write but `delete` takes an optional `ifVersion`.
- **`create(fields, { id })` keeps an id you already have**, for users moved in
  from another system: a lowercase UUIDv7 no user holds (`USER_INVALID`
  otherwise, `LOGIN_TAKEN` for a taken id, nothing written), and `user.created`
  names it. Without `id`, janus mints one. See
  [Keeping an existing id](./docs/guide/users.md#keeping-an-existing-id).
- **`findMany(ids)`** answers the type's users **in the order the ids were
  given**, each once — a repeated id at its first place. An id `find` answers
  `null` for — malformed, unknown, another type's — is **left out**, so match
  by `user.id`, never by position. `[]` answers `[]` without reaching the
  store; a long list is read 100 ids per query. One query when the users store
  implements the optional `findUsers` (the reference store, `janus-drizzle`,
  `janus-mongo`); otherwise `findUser`, ten at a time
  ([users](docs/guide/users.md#several-users-at-once--findmany)).
- **`delete(user)`** deletes the user together with every session and one-time
  token they had, so nothing of theirs is kept: a token holds the e-mail it was
  sent to. The user goes first, so an outage half-way leaves only sessions and
  tokens that authenticate nobody. It is idempotent, and calling it again
  finishes the job. It answers `false` for an unknown id, or for one of another
  type, and leaves that user untouched.
- **Shared**: `authenticate`, `signOut`, `signOutEverywhere(user, { except, issuedBefore })`, `sessions.list(user)`, `sessions.revoke(user, sessionId)` and `sessions.reauthenticate(user, sessionId, { amr, at })` ([guide](docs/guide/sessions.md#listing-and-revoking-one-users-sessions--authsessions)), with `{ deviceLabel }` on any sign-in
  (`issuedBefore` ends only the sessions created **strictly before** that
  `Date`: one opened at that very millisecond stands, and anything but a valid
  `Date` throws a `TypeError`),
  `findUser` and `getUser` across types, `cookie.serialize(token, session)` and
  `cookie.clear()` — `HttpOnly; SameSite=Lax; Secure` unless you say otherwise
  — and `collectExpired`, which deletes lapsed sessions and lapsed one-time
  tokens.
- **Password guessing is throttled**, on by default: past ten passwords
  tried at one login in a 15-minute window, `signIn` refuses every one — the
  right password included — with `CREDENTIALS_INVALID`, `reason:
  'throttled'` and `retryAfter`, the seconds until the next window. Nothing
  locks, a login nobody holds is counted alike, and a password sign-in that
  opens a session — after its second factor, when one is active — starts
  the count again. `changePassword` counts in the same budget: a wrong
  `current` is one more password tried at the login, and past the limit it
  is refused alike, with `retryAfter`. `signIn: { throttle: { attempts, window } }`
  changes it, `signIn: { throttle: false }` turns it off; a store that
  cannot count throws `STORE_FAILED`
  ([passwords](docs/guide/passwords.md#password-guessing-is-throttled)).

  ```ts
  janus({ user, password: { login: 'email' }, store, hasher, signIn: { throttle: { attempts: 5, window: '1h' } } });
  ```
- **Requests that send e-mail are throttled**, on by default: past five
  e-mails asked in a 10-minute window, a request refuses with
  `MailThrottledError` (`MAIL_THROTTLED`, 429) and `retryAfter`, and issues,
  spends and rotates nothing: the last link or code sent still works.
  **Each flow counts on its own**: per address for
  `magicLink.request`, `signInCode.request` and `resetPassword.request` — an
  address nobody holds is counted and refused alike — and per user for
  `verifyEmail.send`, `changeEmail.send` (and, for its new address, per
  address too) and for `stepUp.request` when it e-mails a code.
  `prepare` counts as `request` does, in the same window
  ([requests in two steps](#requests-in-two-steps--prepare)).
  `mail: { throttle: { attempts, window } }` changes it, `mail: { throttle:
  false }` turns it off; a store that cannot count throws `STORE_FAILED` and
  nothing is issued
  ([e-mail flows](docs/guide/email-flows.md#requests-that-send-e-mail-are-throttled)).

  ```ts
  janus({ user, store, mail: { throttle: { attempts: 3, window: '1h' } } });
  ```
- **Sessions** last `'7d'` and slide: `authenticate` renews one once `renewAfter`
  (`'1d'`) has passed, writing at most once per period, and says so with
  `renewed`. The token is handed back once; the store only holds its `sha256`.
  `session: { absolute: '30d' }` adds a cap from sign-in that no use extends
  ([sessions](docs/guide/sessions.md#an-absolute-cap)).

**Hashers.** `scryptHasher()` runs on Node and on Bun, with no dependency and
OWASP's parameters (N = 2^17, r = 8, p = 1). `bunHasher()` is argon2id through
`Bun.password`, on Bun only. Each hasher caps how many hashes and verifies run at
once, because every call holds memory (about 128 MiB for scrypt, 64 MiB for
argon2id): `{ concurrency }` defaults to 2 for `scryptHasher()` and 4 for
`bunHasher()`, and calls past the cap wait their turn. There is no silent
fallback: a user type with a password and no `hasher` is refused at wiring. Hashes describe themselves
(`$scrypt$ln=17,r=8,p=1$…`, `$argon2id$…`). Wire the hashers a database was
written with as `verifiers`, and every one of them can verify while exactly one
hashes.

**Rehash on sign-in.** When a password matches a stale hash, `signIn` rewrites
it with `hasher`. A hash is stale when a `verifiers` hasher wrote it, or when
`hasher` wrote it with other parameters than it uses now: a raised scrypt
`cost`, or argon2id parameters other than the pinned `m=65536,t=2,p=1`. Moving
off a hasher, or raising its cost, therefore reaches every active user with no
migration to run. The password's `updatedAt` is kept, since the password did not
change; the user's `version` moves. The write happens only at the version just
read. If a concurrent update wins, the sign-in still succeeds and the next
sign-in tries again. An outage on that write still fails the sign-in.

**The port.** `JanusStores` is three stores — `UserStore`, `SessionStore`,
`TokenStore`, whose records are `UserRecord`, `SessionRecord` and
`TokenRecord` — in the slots `users`, `sessions`, `tokens`,
cut where atomicity is not required, so sessions can live in Redis while users
live in MongoDB. `createMemoryStores()` is the reference implementation. It is
shipped for your own tests, and it is what to compare against when writing an
adapter. `assertStores(store, where)` is the check `janus()` runs on it, for an
adapter that wants to fail as early. The six rules an adapter keeps are
written on the port's types.

**An optional fourth slot, `socialLinks`.** `JanusStores.socialLinks?` is a
`SocialLinkStore` — the accounts a user has linked to an external provider,
a `SocialLinkRecord` each: `{ provider, accountId, userId, email, createdAt }`.
It is new in 0.38 and **optional**: an adapter that does not write it still
compiles, and `assertStores` checks it only when it is there. The pair
`(provider, accountId)` is unique and compared byte for byte, so `insertSocialLink` is
one atomic insert-if-absent that answers the stored record — its own, or the
holder's when the pair was already linked, in which case nothing is written;
`deleteSocialLink` is conditional on the owner. Deleting a user deletes their
links (`deleteUserSocialLinks`) after their API keys. `createMemoryStores()`
provides the slot; the Mongo and Drizzle adapters wire it too.

**An optional fifth slot, `passkeys`.** `JanusStores.passkeys?` is a
`PasskeyStore` — the WebAuthn credentials a user registered, a `PasskeyRecord`
each: `{ credentialId, userId, publicKey, counter, transports, aaguid,
backupEligible, backedUp, name, createdAt, lastUsedAt }`. `credentialId` is
unique and compared byte for byte, so `insertPasskey` is one atomic
insert-if-absent that answers the stored record (the holder's when the
credential was already registered); `publicKey` (COSE, base64url) round-trips
byte for byte. `recordPasskeyUse(userId, credentialId, { counter, backedUp,
lastUsedAt }, ifCounter)` is one conditional write: it answers the updated
record, or `null` when the counter is no longer `ifCounter` (so two concurrent
uses cannot both pass), the passkey is another user's, or there is none.
`renamePasskey` and `deletePasskey` are conditional on the owner and answer
`true` or `false`. Deleting a user deletes their passkeys
(`deleteUserPasskeys`). `createMemoryStores()` provides the slot; the flows that
use it are [`auth.passkeys`](#passkeys-as-a-second-factor-or-the-first).

**The `PasskeyVerifier` port.** The core does no WebAuthn: it makes and stores
the challenge, and calls a `PasskeyVerifier` for the rest —
`registrationOptions` and `authenticationOptions` shape the JSON the browser
needs, `verifyRegistration` and `verifyAuthentication` check what it answered.
**A refusal is an answer, a failure throws**: a response that does not verify
is `{ ok: false, reason }` with `reason` one of `malformed`, `challenge`,
`origin`, `rpId`, `userVerification`, `signature`, `counterRegression` (the
counter went backwards; a counter of `0` is never one) or `unsupported`; only
an unexpected failure of the library or the infrastructure throws, and the
core lets it propagate. Success is `PasskeyRegistration` (the fields of a
`PasskeyRecord`) or `PasskeyAssertion` (`counter`, `backedUp`,
`userVerified`). `@softistx/janus-passkeys` implements it on
`@simplewebauthn/server`; so can your own code.

The port holds what one-time codes need: a user's `secondFactor` (a TOTP
secret the core seals before a store sees it, or `null`), a token's
`codeHash` and `attempts`, and `TokenStore.countAttempt`, which counts one
attempt in one conditional write:

```ts
import { createMemoryStores, mintId } from '@softistx/janus';

const { tokens } = createMemoryStores();
const tokenHash = 'a'.repeat(64); // the core stores sha256 of the secret
await tokens.insertToken({
	tokenHash,
	kind: 'signInCode',
	userId: mintId(),
	address: 'ada@example.test',
	codeHash: 'c'.repeat(64),
	attempts: 0,
	expiresAt: new Date(Date.now() + 10 * 60_000),
	spentAt: null,
	createdAt: new Date(),
});

await tokens.countAttempt(tokenHash, 'signInCode'); // { …, attempts: 1 }
await tokens.countAttempt(tokenHash, 'verifyEmail'); // null: no token of that kind
```

`spendUserTokens(userId, kind, at, except?)` spends the unspent tokens of one
user and one kind — but the one whose hash is `except` — and answers how many:
what issuing a sign-in code and writing a password call:

```ts
const userId = mintId();
const now = new Date();
const code = (tokenHash: string) => ({
	tokenHash,
	kind: 'signInCode' as const,
	userId,
	address: 'ada@example.test',
	codeHash: 'c'.repeat(64),
	attempts: 0,
	expiresAt: new Date(now.getTime() + 10 * 60_000),
	spentAt: null,
	createdAt: now,
});
const kept = code('d'.repeat(64));
await tokens.insertToken(kept);
await tokens.insertToken(code('e'.repeat(64)));
await tokens.spendUserTokens(userId, 'signInCode', now, kept.tokenHash); // 1: the other one
await tokens.spendUserTokens(userId, 'signInCode', now); // 1: `kept`, now
await tokens.spendUserTokens(userId, 'signInCode', now); // 0: none left unspent
```

`session.amr` lists the RFC 8176 methods a session proved (`pwd`, `otp`,
`hwk` + `user`, `fed`, `mfa`), extended by each step-up; `authenticatedAt` is
the last proof. `AMR` is the mapping and `isMultiFactor(session)` answers
whether more than one factor was proved ([guide](docs/guide/sessions.md#what-the-session-proved--amr)):

```ts
import { isMultiFactor } from '@softistx/janus';

const current = await auth.authenticate(request);
current?.session.amr; // ['pwd', 'otp', 'mfa']
current && isMultiFactor(current.session); // true
```

`reauthenticateSession(id, at, amr?)` moves a standing session's `authenticatedAt`
— what a step-up writes once a signed-in user proved again who they are —
never lowering it, and, when `amr` is given, adds its methods to the session's `amr` (the RFC 8176 methods
proved, [`session.amr`](docs/guide/sessions.md#what-the-session-proved--amr)),
and answers `null` for a revoked one, which it never brings back:

```ts
const { sessions } = createMemoryStores();
const session = {
	id: mintId(),
	tokenHash: 'f'.repeat(64),
	userId: mintId(),
	authenticatedAt: new Date('2026-01-01T00:00:00.000Z'),
	expiresAt: new Date(Date.now() + 86_400_000),
	revokedAt: null,
	createdAt: new Date('2026-01-01T00:00:00.000Z'),
};
await sessions.insertSession(session);
await sessions.reauthenticateSession(session.id, new Date()); // { …, authenticatedAt: now }
```

A token of kind `stepUp` is that confirmation's challenge: kept apart from
`signInCode`, so neither is ever redeemed as the other. A token of kind
`magicLink`, new in 0.15, is a sign-in link's, kept apart from `signInCode`
the same way: a sign-in code's challenge is held by whoever asked for it,
and must never sign anyone in as a link. A store that lists the kinds — a
`CHECK`, a validator's enum — adds `magicLink`. A token of kind
`changeEmail`, new in 0.23, is the link sent to a user's new address: its
`address` is that new address and its `codeHash` the address it replaces,
kept apart from `verifyEmail` so neither is redeemed as the other. The same
store adds `changeEmail`. A token of kind `socialFlow`, new in 0.38, is the
state of a social sign-in or link between the redirect to the provider and its
callback: its `address` is `''` and its `codeHash` the keyed hash that binds the
flow cookie's contents. The same stores add `socialFlow`. A token of kind
`passkeyRegistration` is the challenge of one passkey registration in progress;
the same stores add it. A store that lists kinds (a `CHECK`, an enum) must
accept each new kind **before** the version that writes it is deployed.

An adapter written against `@softistx/janus` 0.3 does not compile against this
port until it implements `countAttempt`, nor one written against 0.6 until it
implements `spendUserTokens`, nor one written against 0.11 until it
implements `reauthenticateSession`, and `janus()` refuses each at wiring —
[Writing an adapter](docs/guide/adapters.md) has the contracts:
[`countAttempt`](docs/guide/adapters.md#tokenstorecountattempt),
[`spendUserTokens`](docs/guide/adapters.md#tokenstorespendusertokens) and
[`reauthenticateSession`](docs/guide/adapters.md#sessionstorereauthenticatesession).
A store that lists the token kinds — a `CHECK`, a validator's enum — adds
`stepUp`.

### Several issuers — `createJanusIssuers`

One process, several tenants: a bounded in-process cache of `janus()` instances,
one per issuer, chosen per request. It builds each instance once (concurrent
first requests share the build), rebuilds it when `resolve` answers a new
`version`, and drops the least recently used past `cache.max`.

```ts
import { createJanusIssuers, janus } from '@softistx/janus';

const issuers = createJanusIssuers({
	resolve: (request) => tenants.byHost(new URL(request.url).host), // { issuer, version } | null
	build: (tenant) => janus({ user, store: stores.for(tenant.issuer), hasher }),
	cache: { max: 100, idle: '1h' }, // the defaults
});

const auth = await issuers.forRequest(request); // the built instance, typed; null: no such issuer
issuers.evict('acme'); // the next request builds it again
```

A failing `resolve` or `build` rejects and is never read as `null`. See
[Several issuers](docs/guide/issuers.md).

### Second factor — `secondFactor`

```ts
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';

const auth = janus({
	user: z.object({ email: z.email() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	secondFactor: {
		issuer: 'Example',                                           // shown in the authenticator app
		keys: [{ id: '2026-09', key: process.env.TOTP_KEY ?? '' }], // openssl rand -base64 32
	},
});

const { secret, uri } = await auth.secondFactor.enroll(user); // show uri as a QR code, secret beside it
const { recoveryCodes } = await auth.secondFactor.activate(user, code); // the first code: the factor is active
// recoveryCodes: ten, 'xxxxx-xxxxx' — show them now, no call answers them again

const result = await auth.signIn({ email, password });
if (result.status === 'secondFactor') {
	// no session yet: keep result.challenge for the next request — never in a URL or a log
	const signedIn = await auth.secondFactor.confirm(result.challenge, code); // { status: 'signedIn', method: 'totp', … }
	// phone gone? a recovery code instead, spent once:
	// await auth.secondFactor.recover(result.challenge, recoveryCode) // { method: 'recovery', recoveryCodesLeft: 9, … }
}

await auth.secondFactor.recoveryCodesLeft(user);             // 9, or null without an active factor
await auth.secondFactor.regenerateRecoveryCodes(user, code); // { user, recoveryCodes }: ten new, the old ones end
await auth.secondFactor.spendRecoveryCode(user, recoveryCode); // { user, recoveryCodesLeft }: no session, no event, same attempts
await auth.secondFactor.reseal({ batch: 100, after: null });   // after a key rotation: { scanned, resealed, current, skipped, unreadable, nextCursor }
await auth.secondFactor.disable(user);                       // the factor and its recovery codes
```

A TOTP second factor — the six-digit codes of any authenticator app — for
every user type with a password, and every passwordless type with an e-mail. A challenge takes five codes (`CODE_ATTEMPTS`, exported, for an app that puts its own per-challenge limit in front), and an account ten per 15 minutes across all its challenges (`secondFactor: { throttle: { attempts, window } }`, `false` to turn it off; [guide](docs/guide/second-factor.md#attempts)).

The `secondFactor.throttle` window is separate from the one `regenerateRecoveryCodes` counts in (shared with an app-code `stepUp.confirm`): neither spends the other's attempts.

Keeping the keys in one variable (`"id:key,id:key"`)? `parseSealingKeys(process.env.TOTP_KEYS ?? '', { refuse: ['dev'], where: 'TOTP_KEYS' })` (`where` names the variable in a refusal) returns the `keys`, first seals, every one opens, and refuses a malformed list or a named development key ([guide](docs/guide/second-factor.md#keeping-the-list-in-one-variable)).

Sealing a secret of your own with the same keys? `sealerFor(keys, 'integration-keys')` returns `{ seal(id, plaintext), unseal(id, sealed), sealWith, needsReseal(sealed) }` with a key derived for that purpose, so it never shares one with the second factor; `unseal` answers `null` on any failure ([guide](docs/guide/second-factor.md#sealing-your-own-secrets-sealerfor)).

Handing out a signed, expiring link (a download URL, an unsubscribe link)? `signToken(keys, 'download', payload, { expiresIn: '15m' })` returns `v1.<key id>.<payload>.<HMAC>` and `verifyToken(keys, 'download', token)` answers `{ payload, expiresAt, keyId, needsResign }` or `null` (expired, changed, another purpose, a key no longer held), with the same keys and rotation as `sealerFor` ([guide](docs/guide/signed-tokens.md)). Magic links do not use it: they store a hashed one-time secret.

- **`signIn` answers a union once `secondFactor` is configured**:
  `{ status: 'signedIn', user, session, token }`, or
  `{ status: 'secondFactor', challenge, expiresAt, userId }` for a user whose factor
  is active. Switch on `status`: reading `token` before that is a compile
  error. Without `secondFactor`, `signIn` answers a session, as before.
- **A factor is enrolled, then active.** `enroll` answers the secret and its
  `otpauth://` URI once; enrolling again replaces a factor still waiting.
  `activate` checks a first code, and only then does `signIn` ask for one —
  `hasSecondFactor` says so.
- **`confirm(challenge, code)`** opens the session. A challenge lives `'5m'`
  (`secondFactor.challenge`) and takes five attempts: a wrong code is
  `CODE_INVALID` with `attemptsLeft`, and the fifth spends the challenge. A
  code is accepted once, so a replay is `CODE_INVALID` too.
- **Which proof opened the session.** `confirm` answers `method: 'totp'`,
  `recover` `method: 'recovery'` and `confirmPasskey` `method: 'passkey'`
  (`SecondFactorProof`), so an application can alert on a recovery-code
  sign-in or record its own `amr` value. The session's `amr` says it too:
  `otp`, `mfa` for an app code and `rec`, `mfa` for a recovery code
  (RFC 8176); `session.id` is on the result.
- **Recovery codes, for a lost phone.** `activate` answers a
  `RecoveryCodesIssued` — `{ user, recoveryCodes }`, ten single-use codes,
  shown once, stored only as keyed hashes. `recover(challenge, code)` redeems a
  sign-in's challenge with one instead of the app's code, sharing its five
  attempts, and answers a `RecoveredSignIn`: the session with
  `recoveryCodesLeft`. `recoveryCodesLeft(user)` reads that count again —
  for a `user.recoveryCodeUsed` listener, which has the id only — and
  answers `null` for a user with no active factor.
  `regenerateRecoveryCodes(user, code)` replaces them all,
  on a fresh code from the app, and answers a `RecoveryCodesIssued` too;
  `disable` removes them. `regenerateRecoveryCodes` takes five attempts per user per 15-minute
  window, counted by the store: a wrong code is `CODE_INVALID` with
  `attemptsLeft`, and past the fifth every call is refused until the next
  window, with `reason: 'throttled'` and `retryAfter`, the seconds until it
  frees (`stepUp.confirm` with an app's code shares the window).
  `spendRecoveryCode(user, code)` spends one outside a sign-in — to turn the
  factor off from a standing session — and answers
  `{ user, recoveryCodesLeft }`: no session, no event, the same five
  attempts per window as `regenerateRecoveryCodes`.
- **`keys` seal every TOTP secret** with AES-256-GCM before a store sees it,
  and key the recovery codes' hashes. The first seals and every key opens, so
  keys rotate: put the new one first, keep the old one until no secret is
  sealed and no recovery code hashed with it.
- **The first proof of an e-mail by a sign-in code or link removes the
  factor too**, active or waiting, with its recovery codes: whoever enrolled
  it had not proved the address. Send `verifyEmail` before offering
  `enroll`, and an owner's factor is never dropped this way.
- **Asking for a password or a code before `enroll`, `disable` or
  `regenerateRecoveryCodes` is your policy**, not the library's — a recent
  `session.authenticatedAt` is one rule. `regenerateRecoveryCodes` asks for
  the app's code itself.

[The second factor guide](docs/guide/second-factor.md) has every option,
error and state, recovery codes, key rotation, and sign-in routes with the
challenge in a cookie.

### Sign-in codes — `signInCode`

```ts
import { z } from 'zod';
import { createMemoryStores, janus } from '@softistx/janus';

const auth = janus({
	user: z.object({ email: z.email(), name: z.string() }), // no password: codes only
	store: createMemoryStores(),
});

const issued = await auth.signInCode.request(email); // null for nobody, or an inactive user
if (issued !== null) {
	await sendMail(issued.email, `Your sign-in code: ${issued.code}`); // the code, and only the code
}
// answer the same page either way; keep issued.challenge with the visitor — a cookie, never a URL

const signedIn = await auth.signInCode.confirm(challenge, code); // { status: 'signedIn', user, session, token }
```

A six-digit code sent to the user's e-mail signs them in, with no password.

- **On every user type with an e-mail**, with a password or without one. A
  type with no password signs in by code alone; a type with no e-mail has no
  `signInCode` at all.
- **`request(email)` answers `null`** when nobody of this type holds that
  e-mail, or the user is inactive — never say which. It answers the `code`
  for the e-mail and the `challenge` for the visitor; the code's hash is
  stored, keyed by the challenge.
- **`signInCode: { signUp: true }`** (per user type, off by default) also
  issues a code for an address nobody holds (`issued.user` is `null`), writing
  no user; the first `confirm` creates them with the e-mail proved and answers
  `created: true`. The schema must accept the address alone, and a disguised or
  malformed address gets `null`. A function in
  place of `true` refuses the addresses it does not answer `true` for. A code
  or link confirmed ends the address's other sign-up tokens stored at that
  moment, of both kinds
  ([guide](docs/guide/sign-in-code.md#signing-up-on-the-first-code)).
- **`confirm(challenge, code)`** marks the e-mail verified and opens the
  session. A challenge lives `'10m'` (`tokens.signInCode`) and takes five
  attempts: a wrong code is `CODE_INVALID` with `attemptsLeft`, and the fifth
  spends it. A move of the e-mail by `update` or `changeEmail.confirm` spends
  the user's code (`TOKEN_SPENT`), [a sign-up code of an address
  aside](docs/guide/users.md#moving-the-e-mail-ends-what-was-e-mailed); an
  address written outside janus is `TOKEN_STALE`.
  A user deactivated since is `USER_INACTIVE`.
- **An e-mail proved for the first time drops the password and the second
  factor, signs out every session and revokes every API key** before the new one opens, as
  `resetPassword.confirm` does for the password: whoever registered the
  address without holding its inbox keeps nothing, and the owner is asked
  for no factor they never set. `user.passwordChanged` follows
  `user.emailVerified` when a password was dropped, then
  `user.secondFactorDisabled` when an active factor was. An e-mail already
  verified changes nothing.
- **An active second factor is still asked for** on an e-mail already
  verified: with `secondFactor` configured, `confirm` answers `SignInResult`
  on a type with a password or an e-mail, and a user whose factor is active gets a
  challenge for `secondFactor.confirm` — switch on `status`, as after
  `signIn`.

[The sign-in code guide](docs/guide/sign-in-code.md) has the request that
tells nobody who exists, the challenge in a cookie, every error, and a test.

### Sign-in codes by phone — `phoneCode`

```ts
import { z } from 'zod';
import { createMemoryStores, janus } from '@softistx/janus';

declare function sendSms(to: string, text: string): Promise<void>; // your SMS provider

const auth = janus({
	users: {
		member: {
			schema: z.object({ phone: z.string(), name: z.string().optional() }),
			phone: { field: 'phone', signUp: true }, // the opt-in: a field called `phone` is not enough
		},
	},
	store: createMemoryStores(),
});

const issued = await auth.member.phoneCode.request('+237 600 000 001'); // null for nobody (without signUp), or an inactive user
if (issued !== null) {
	await sendSms(issued.phone, `Your sign-in code: ${issued.code}`); // yours: janus issues and checks, you send
}
// answer the same page either way; keep issued.challenge with the visitor — a cookie, never a URL

// on the visitor's next request, with the challenge you kept and the code they typed:
declare const challenge: string, code: string;
const signedIn = await auth.member.phoneCode.confirm(challenge, code); // { status: 'signedIn', user, session, token }
```

The e-mailed code, on a phone number: six digits, five attempts, `'10m'`
(`tokens.signInCode`, shared), and `janus` never sends it.

- **A type opts in with `phone: 'phone'`** (the field name) **or
  `phone: { field, signUp }`** (`PhoneConfig`), per type — `phone` beside
  `users` is a compile error. The type then has `phoneCode.request`,
  `prepare` and `confirm`, shaped as `signInCode`'s, beside it when the type
  has an e-mail too.
- **The number is E.164 only**: separators stripped, a leading `00` read as
  `+`, then `+` and 8 to 15 digits. No national form (`06…`) is read:
  convert it first. Another value is `USER_INVALID`, before anything is
  counted — on a request, and on a user created or updated with it. The
  number is a login of the type: unique, looked up as E.164.
- **`signUp: true`** also issues a code for a number nobody holds
  (`issued.user` is `null`); the first `confirm` creates the user from
  `{ [field]: phone }`, phone proved, and the schema must accept the number
  alone. Without it, `null` for nobody; with it, `null` only for an inactive
  holder.
- **One live code per user, across both channels**, unless
  `signInCode: { live: 'all' }`: a phone code and an e-mailed one share a kind,
  so a new request on either spends the other, and a challenge from one is `TOKEN_UNKNOWN` on the other's `confirm`.
- **Throttled per number** with the mail throttle's numbers, in a count of its
  own: `MAIL_THROTTLED` with `retryAfter`.
- **Users of a phone type carry `phoneVerified`** (`PhoneProof`); changing the
  number makes it `false` again. **The first proof of a number drops the
  password and the second factor, removes the avatar, signs out every
  session and revokes every API key**, as an e-mail's does, and sends
  `user.phoneVerified`. It does not prove the e-mail. An active second factor
  is still asked for: narrow `confirm`'s answer on `status` there.
- **On a type with both channels** the phone field must be optional. A phone's
  first proof on an account whose e-mail is proved is refused
  (`PHONE_CHANGE_NEEDS_PROOF`) and the account keeps everything, the unproved
  number detached; an e-mail's first proof (code, link, reset, verification)
  removes the phone. A factor or passkey never stands beside an unproved
  number: `update` and enrolment refuse with the same code
  ([guide](docs/guide/phone-code.md#two-channels-on-one-account)).
- **Proving a number from the account**: `auth.patient.changePhone.request(user, phone)`
  sends a code (yours to deliver) to the new number, and
  `changePhone.confirm(request, challenge, code)`, in the user's own session,
  writes it proved. Nothing is purged: password, factor, passkeys and sessions
  stay ([guide](docs/guide/phone-code.md#proving-a-number-from-the-account-changephone)).
- **The users store must keep `phoneVerifiedAt`** (`users.phoneProof: true`):
  `createMemoryStores()` and `@softistx/janus-mongo` do, and
  `@softistx/janus-drizzle` needs `defineJanusTables({ phone: true })` — a
  migration. `janus()` throws a `TypeError` otherwise.

[The phone code guide](docs/guide/phone-code.md) has the request that tells
nobody who exists, the challenge in a cookie, sign-up on the first code, every
error, and a test.

### Sign-in links — `magicLink`

```ts
const issued = await auth.magicLink.request(email); // null for nobody, or an inactive user
if (issued !== null) {
	const link = `https://app.example/sign-in/link?token=${issued.token}`; // a page of yours
	await sendMail(issued.email, `Sign in: ${link}`); // the token in the e-mail, and nowhere else
}
// answer the same page either way: nothing reaches the visitor, so there is nothing to forge

// the page's button POSTs the token back — never confirm on the link's GET
const signedIn = await auth.magicLink.confirm(token); // { status: 'signedIn', user, session, token }
```

A link sent to the user's e-mail signs them in: a sign-in code with nothing
to type.

- **On every user type with an e-mail**, with a password or without one, as
  `signInCode`. A type with no e-mail has no `magicLink` at all.
- **`request(email)` answers `null`** when nobody of this type holds that
  e-mail, or the user is inactive — never say which. It answers a `token` of
  32 random bytes, base64url, for a link; only its hash is stored. One link
  is live per user: a new `request` spends the ones before (`magicLink: { live:
  'all' }` keeps them all, and the one followed spends the rest). A link and a
  code are separate: asking for one leaves the other live.
- **`confirm(token)`** spends the token in one conditional write — of two
  confirmations at once, one signs in — marks the e-mail verified and opens
  the session. A link lives `'15m'` (`tokens.magicLink`); there are no
  attempts, since there is nothing to guess. `TOKEN_STALE`, `USER_INACTIVE`,
  an active second factor and **an e-mail proved for the first time — the
  password, the second factor and the avatar dropped, every session signed out, every API key revoked** — are
  handled as for a code.
- **Not ended by a password write, nor limited by the sign-in throttle**:
  the password proves nothing a link does, and that throttle counts
  passwords. The mail throttle counts `request` per address, five per
  10 minutes (`MAIL_THROTTLED`); the last link sent still works. Limit it per
  client yourself.
- **`magicLink: { signUp: true }`** (per user type) signs up on the first link,
  as `signInCode.signUp` does on the first code
  ([guide](docs/guide/magic-link.md#signing-up-on-the-first-link)).
- **`magicLink: { enabled: false }`** in `janus()` switches it off (`true`
  when absent, so nothing changes). `request`, `prepare` and `confirm` then
  throw `MAGIC_LINK_DISABLED` (404) before any store access: no throttle
  count, no token issued or spent, nothing to send. `auth.magicLink.enabled`
  is the state, to hide the button without a second flag.

[The sign-in link guide](docs/guide/magic-link.md) has the page that
confirms from a `POST` so mail scanners spend nothing, every error, routes
and a test.

### Changing an e-mail — `changeEmail`

```ts
// Gate it: only a user who just proved who they are (assertFresh, or a step-up).
const issued = await auth.changeEmail.send(user, newEmail); // { token, email, expiresAt }
const link = `https://app.example/email/confirm?token=${issued.token}`;
await sendMail(issued.email, link); // the NEW address; say "ignore it if it was not you"

// the page's button POSTs the token back — never confirm on the link's GET
const changed = await auth.changeEmail.confirm(token); // now at the new address, verified

// from a signed-in session, bind the link to the caller (another user's link
// is TOKEN_UNKNOWN and is not spent, so its owner can still use it)
await auth.changeEmail.confirm(token, { user: session.user });
```

A link sent to the **new** address moves the user there: nothing changes
until it is followed, and following it proves the address.

**Confirming moves the requester's whole account to the new address** — the
password, the avatar and the second factor go with it, so whoever holds the new inbox
and follows the link signs in with them. The mail to the new address should
say so, and say "ignore it if it was not you".

**Send the link to the new address with `@softistx/janus-mail` 0.10.0 or later**:
`mail.changeEmail(issued, { name })` (its `links.changeEmail` is the page
above), and it sends the notice to the former address, `emailChanged`, once
the link is redeemed. `mail.verifyEmail(issued)` is not the change-of-e-mail
mail: it would tell the new address to verify, not that the account moves
there. Without janus-mail, send it with your own mailer.

- **On every user type with an e-mail**, with a password or without one. The
  address is validated by the type's schema as `update` would: a malformed
  one is `USER_INVALID` at `send`, and so is the user's current address
  (equal once normalised): a change moves to another one, and verifying the
  current one is `verifyEmail`'s job. That refusal spends nothing.
- **`send(user, email)`** takes a user you hold, so it is yours to gate:
  behind `assertFresh` or a step-up, since whoever changes the e-mail takes
  over password resets. An inactive user is `USER_INACTIVE`. One link is
  live per user: a new `send` spends the ones before. It lives `'1h'`
  (`tokens.changeEmail`). Throttled per new address and per user, five per
  10 minutes each (`MAIL_THROTTLED`, carrying the user's id), before anything
  is issued. The user is counted first, so an account past its own count
  exhausts no address; an address other people exhausted costs the asking
  user one of their own.
- **Whether the address is taken is not asked at `send`**: it would tell who
  has an account. `confirm` writes, and the store's own unique constraint
  answers `LOGIN_TAKEN` — the token already spent, nothing written.
- **`confirm(token)`** spends the token, moves the user to the address and
  marks it verified. The password, the second factor and the sessions are
  untouched. A link whose e-mail is no longer the one `send` was asked from
  is `TOKEN_SPENT` after an `update` that moved it (`update` spends the
  links) or after a newer link; `TOKEN_STALE` comes from a write outside
  janus, or from a `send` racing an `update`, and is checked again on the
  record written. A write racing `confirm` is `VERSION_CONFLICT`, after the
  token is spent. The user's sign-in codes and links are spent before the
  address is written; if that fails, `confirm` rejects with `STORE_FAILED`,
  the e-mail has not changed, and the user asks for a new change link.
- **Events**: `user.emailChanged`, carrying `formerEmail`, then
  `user.emailVerified`. An `update` that moves the e-mail spends the
  user's pending change links, and their sign-in codes and links, so a move
  back to the old address revives none of those. A sign-up code or link of an
  address is not the user's and stays: see [moving the
  e-mail](docs/guide/users.md#moving-the-e-mail-ends-what-was-e-mailed).
- **With several user types**, `auth.admin.changeEmail.confirm(token)` answers
  `TOKEN_UNKNOWN` for a token issued to a user of another type — and the token
  is spent. A confirmation page that does not know the type calls the root's
  instead, which reads the user the token was issued to, whatever their type,
  and confirms exactly as their type does (`send` stays on each type):

  ```ts
  await auth.admin.changeEmail.send(admin, newEmail);
  const changed = await auth.changeEmail.confirm(token); // changed.type === 'admin'
  ```

  It exists when at least one type has an e-mail, so a type cannot be named
  `changeEmail`. Its type is `AnyTypeChangeEmailApi`.

[The e-mail flows guide](docs/guide/email-flows.md#changeemail) has a Hono
route for each step, with the notice to the former address.

### Confirming a link at the root of several types

`confirm(token, { user })` binds a link to one user: see the trap under [Traps](#traps), *A sign-up with `signUp.prepare` can squat somebody's address*.

A type's own `confirm` — `auth.admin.verifyEmail.confirm`,
`auth.admin.resetPassword.confirm`, `auth.admin.changeEmail.confirm` — answers
`TOKEN_UNKNOWN` for another type's token, **and spends it**. A page that
follows a link without knowing the type calls the root's, from a `POST`:

```ts
await auth.admin.verifyEmail.send(admin);
const verified = await auth.verifyEmail.confirm(token);              // AnyTypeVerifyEmailApi: a type has an e-mail
const reset = await auth.resetPassword.confirm(token, newPassword);  // AnyTypeResetPasswordApi: a type has a login and an e-mail
const changed = await auth.changeEmail.confirm(token);               // AnyTypeChangeEmailApi: a type has an e-mail
// behind a session, bind each to the caller: confirm(token, { user: session.user }) — another user's link is TOKEN_UNKNOWN, unspent (see Traps)
```

Each reads the user the token was issued to, whatever their type, and does
what their type's `confirm` does: the same write, events and refusals, and
`type` in the answer says which type it was. `send`, `proveFirst`, `request`
and `prepare` stay on each type. No type may be named `verifyEmail`,
`resetPassword` or `changeEmail`. **The root reset checks the password against
the strictest `minLength`** before it spends the link — see
[Traps](#traps).

### Requests in two steps — `prepare`

```ts
// In the visitor's request: counted, nobody looked up — the same time for any address.
// Past the limit it throws MailThrottledError: answer 429 with retryAfter, which
// @softistx/janus-hono's janusErrors() and @softistx/janus-graphql do for you.
const pending = await auth.magicLink.prepare(email); // { send() }

// Off the visitor's request: looked up, issued, mailed — or nothing, for nobody.
void (async () => {
	const issued = await pending.send(); // what request answers: { token, email, expiresAt, user } | null
	if (issued !== null) {
		await sendMail(issued.email, `Sign in: https://app.example/sign-in/link?token=${issued.token}`);
	}
})().catch(reportError); // a STORE_FAILED here reaches nobody: log it

// the same page for everybody, whoever holds the address
```

`magicLink.prepare(email)`, `signInCode.prepare(email)` and
`resetPassword.prepare(email)` are `request(email)` cut in two at the mail
throttle's count, so `MAIL_THROTTLED` reaches the visitor while the e-mail
still goes out off their request.

- **`prepare(email)` validates, counts the address, and looks nobody up**:
  the same store calls whoever holds the address, none with
  `mail: { throttle: false }`. Past the limit it is `MailThrottledError`
  with `retryAfter`, and nothing is issued. It shares its count with
  `request`: one window per flow and address.
- **`send()` does the rest of `request`, once** — looks the address up,
  issues, spends the earlier tokens — and answers what `request` answers,
  `null` for nobody. It counts nothing: the count was `prepare`'s. A second
  call is a `TypeError`, and so is a call after one that failed: prepare
  again, which counts again.
- **`signInCode.prepare` also answers the `challenge`**, minted before the
  lookup, so the visitor's cookie is set now, whoever holds the address —
  it replaces the decoy an unknown address needed; for nobody it confirms as
  `TOKEN_UNKNOWN`. `send()` answers the code issued under it.
- Typed per flow: `PreparedRequest<IssuedToken & { user }>` for a link and
  a reset, `PreparedCode<User>` for a code. `verifyEmail.send`,
  `changeEmail.send` and `stepUp.request` have no `prepare`: they take a user the application
  already holds, so their time tells nothing about who has an account.

[The e-mail flows guide](docs/guide/email-flows.md#requests-in-two-steps)
has a route for each flow, with Hono.

### Verifying at sign-up without revealing taken addresses

Three pieces answer the same page for a new address and a taken one, and keep
an unverified address from signing in:

```ts
const auth = janus({
	user: User,
	password: { login: 'email', requireVerifiedEmail: true }, // EMAIL_UNVERIFIED after the right password, no session
	// ...
});

// In the visitor's request: validated (USER_INVALID, PASSWORD_TOO_SHORT), counted per
// address (MAIL_THROTTLED), nobody looked up.
const pending = await auth.signUp.prepare({ email, name, password });

// Off the request: created, or found taken. No session either way.
void pending.send().then(async (outcome) => {
	if (outcome.status === 'created') {
		await sendMail(outcome.issued.email, `Verify: https://app.example/verify?token=${outcome.issued.token}`);
	} else {
		await sendMail(outcome.user.email, 'Somebody tried to sign up with your address');
	}
}).catch(reportError);

// An anonymous resend, counted per address; the visitor's answer never depends on the address.
const again = await auth.verifyEmail.prepare(email);
void again.send().then((issued) => issued && sendMail(issued.email, `Verify: …?token=${issued.token}`));
```

- **`password.requireVerifiedEmail: true`** (a type with an e-mail field; a schema without one is refused at compile time): after a correct password, an
  address never verified is `EMAIL_UNVERIFIED` (403) and no session opens. A
  wrong password, an unknown login and a throttled one answer
  `CREDENTIALS_INVALID` exactly as without the option, so the new code is
  told only to somebody who knows the password. `false` when absent.
- **`signUp.prepare(input)`** validates the fields and the password policy and
  counts the attempt per address (`signUp.prepare` shares nothing with the
  other flows' windows), looking nobody up. Its `send()`, once, answers
  `{ status: 'created', user, issued }` (the account exists, `issued` is the
  verification token to mail, nobody is signed in) or
  `{ status: 'taken', user }` (nothing written: mail the holder a notice).
  It exists only on a type whose **login is its e-mail field**, so the
  address typed is the holder's; elsewhere the type has no `prepare` and a
  call is a `TypeError`. `signUp` itself is unchanged.
- **`verifyEmail.prepare(email)`** counts the address; its `send()` issues
  for the active, unverified user of that type holding it and answers `null`
  for anybody else.

See [the e-mail flows guide](docs/guide/email-flows.md#verifying-at-sign-up-without-revealing-taken-addresses).

### Signing in on your own proof — `signInProven`

```ts
// Accepting an invitation: the proof is the invitation token YOUR server issued and verified.
const invitation = await invitations.redeem(body.invitationToken); // yours: one use, expiring, hashed at rest
if (invitation === null) return new Response(null, { status: 404 });

// The invitation reached the inbox: call verifyEmail.proveFirst before this — see below.
const result = await auth.signInProven(invitation.userId, { device: deviceCookie ?? null });
if (result.status === 'secondFactor') return askForCode(result.challenge); // switch on status, as after signIn
// result: { status: 'signedIn', user, session, token, newDevice, deviceToken }

// A credential proved on another janus instance: carry what it recorded.
await tenant.signInProven(user, { amr: ['pwd', 'otp', 'mfa'], authenticatedAt: provedAt, deviceLabel });
await tenant.sessions.reauthenticate(user, sessionId, { amr: ['otp', 'mfa'], at: provedAt }); // false for another user's session
```

`amr` (RFC 8176 methods, at most sixteen) and `authenticatedAt` (not after now, not older than the session cap) are checked, and an `amr` with `mfa` counts as the second factor; any other option is a `TypeError`.

Signs in a user **the application proved by its own means** — an invitation
token it issued and the person followed, a channel of its own it verified —
with no password, code or link. Every user type has it.

- **Privileged: janus checks no credential, your server carries the
  proof.** Call it only after that proof was verified, and **never with an
  id a request supplied**: whoever chooses the id signs in as anybody. No
  route of `@softistx/janus-hono` or `@softistx/janus-graphql` exposes it.
- **It finishes as every sign-in does**: an active second factor answers a
  challenge for `secondFactor.confirm` (`SignInResult`, the same union as
  `signIn`'s); `device` answers `newDevice` and `deviceToken` and sends
  `user.newDeviceSignedIn` for a new one; an inactive user is
  `USER_INACTIVE`.
- **Takes the user, or their id** (`UserRef`). A malformed id, an unknown
  one, a deleted user or one of another type is `NOT_FOUND`, as for `get`:
  a sign-in that found nobody throws rather than answer something to read
  past.
- **Sends nothing, counts nothing, spends nothing**: no e-mail, no token,
  no mail-throttle or sign-in-throttle count — so a loop of anonymous
  `magicLink.request` on the invitee's address cannot make it answer 429 —
  and links or codes already in the person's inbox still work. It proves
  no e-mail either: `emailVerified` stays as it was, and nothing is dropped
  as on a first proof by link — call `verifyEmail.proveFirst` before it
  when your proof reached the inbox, as an invitation does.

[Sessions](docs/guide/sessions.md#signing-in-on-your-own-proof--signinproven)
has the invitation route in full, and what to verify before the call.

### Finding a user by e-mail — `findByEmail`

```ts
// Accepting an invitation sent to an address: the account may already exist, on a type with no password.
const invitation = await invitations.redeem(body.invitationToken); // yours: verified first
if (invitation === null) return new Response(null, { status: 404 });

const member =
	(await auth.member.findByEmail(invitation.email)) ?? // User | null — counts nothing, sends nothing
	(await auth.member.create({ email: invitation.email, name: '' }));
await auth.member.verifyEmail.proveFirst(member); // the invitation reached the inbox: before signInProven
const result = await auth.member.signInProven(member, { device: deviceCookie ?? null });
```

The user of this type holding the address, or `null` — on **every type with
an e-mail, password or not**. A type with no password has no `findByLogin`,
and needs no password login to be found: declaring one would open the
password and reset flows on it.

- **Normalised as the e-mail flows normalise**: trimmed and lowercased,
  whatever the type's login. A type that signs in with a username is still
  found by its e-mail, and a username that only looks like an address is
  nobody's — the same holder `magicLink.request` and `resetPassword.request`
  would find.
- **Read-only**: counts nothing in the mail or the sign-in throttle,
  issues nothing, writes nothing. An inactive user is answered, as by
  `find` — `signInProven` then refuses them with `USER_INACTIVE`.
- **A value that is no address is nobody's**: not a string, empty once
  trimmed, or holding a NUL or a lone surrogate answers `null` without
  asking the store, as `find` answers a malformed id. An outage is
  `STORE_FAILED`, never `null`.
- **Server-side only**: it tells whether an account exists. See *Traps*.

### Ending what was e-mailed — `revokeEmailSignIns`

```ts
await auth.setActive(user, false);          // first: nothing new is sent to them
await auth.signOutEverywhere(user);         // sessions are not this method's
await auth.revokeEmailSignIns(user.email);
```

Spends every unspent sign-in code and magic link of one address, on **every
type with an e-mail**: the user's, and those a type with `signUp` sent before
anybody held the address, which no user id reaches. It answers nothing, alike
for a known and an unknown address, and rejects with `STORE_FAILED` only. It
ends what is stored when it runs, not a request or a confirmation in flight.
[The users guide](docs/guide/users.md#ending-what-was-e-mailed--revokeemailsignins)
has what it leaves.

### Finding a user, or creating them — `findOrCreate`

```ts
// Accepting an invitation: the account may exist; if not, it is created only when a password was given.
const invitation = await invitations.redeem(body.invitationToken); // yours: verified first
if (invitation === null) return new Response(null, { status: 404 });

const { user } = await auth.findOrCreate(invitation.email, () => {
	if (body.password === undefined) throw new Error('a password is required'); // refused: nothing is written
	return { email: invitation.email, name: body.name }; // no password here: proveFirst drops it, setPassword sets it once
});
await auth.verifyEmail.proveFirst(user);      // drops a squatter's password, factor and sessions: first
if (typeof body.password === 'string') await auth.setPassword(user, body.password); // then the invitee's own
const result = await auth.signInProven(user); // last
```

The user of this type holding `key`, or the one `input()` describes,
created — in one call, with the lost race handled. Typed by the exported
`FindOrCreateApi`; the
[users guide](docs/guide/users.md#finding-a-user-or-creating-them--findorcreate)
has the details. On **every type with a
login or an e-mail**: the key is the login, normalised as `findByLogin`
normalises it, on a type with a password, and the e-mail, normalised as
`findByEmail` does, on a type without one. On a type whose login is a
username, an e-mail key finds an existing user (e-mails are stored as
logins) but can never create one: the input's username is not the key, so
it is `USER_INVALID`.

- **Found: nothing else happens.** The user is answered
  `{ user, created: false }` — an inactive one included — `input` is not
  called and nothing is written.
- **`input` is the refusal point.** It runs only when nobody holds the key,
  and what it throws propagates with nothing written: refuse there what the
  caller must refuse before a write, such as a missing password.
- **The key is a string.** Any other value is `USER_INVALID` before `input()`
  runs.
- **The input must name the key.** Once validated, its login (its e-mail,
  without a password) must equal the normalised `key`, or the call is
  `USER_INVALID` before the write.
- **A lost race is not an error.** When another call created the user between
  the read and the write, the store's `LOGIN_TAKEN` is followed by one more
  read of the key; the winner is answered `{ user, created: false }`. The
  `LOGIN_TAKEN` is rethrown only when that read finds nobody — another login
  of the new user is taken.
- **Created as `create` creates**: the same validation, the same hashing,
  `PASSWORD_TOO_SHORT` below the policy, and `user.created` sent only when
  this call created. Signs nobody in.
- **Server-side only**, an account-existence oracle as `findByEmail` is.

### Marking an e-mail verified as an administrator — `setEmailVerified`

```ts
await auth.setEmailVerified(user, true);                       // checked out of band: the flag alone
await auth.setEmailVerified(user, false, { ifVersion: 3 });    // clear it; a user written since is VERSION_CONFLICT
```

`setEmailVerified(user, verified, options?)` answers the `User` and is on every
type with an e-mail. It writes `emailVerified` and nothing else: the password,
avatar and second factor stay, and no session, API key or token is revoked.
Turning the flag on sends `user.emailVerified`; a flag already as asked is no
write and no event, and turning it off sends no event.

**It is not `proveFirst`.** `proveFirst` is the first proof of an address on
*your server's proof of the inbox* and it removes what a squatter set (password,
avatar, second factor, sessions). `setEmailVerified` has no takeover-proofing:
anything that trusts a verified e-mail then acts on the address as it is. Use
`proveFirst` for a person who just proved the inbox (an invitation) and
`setEmailVerified` for an administrator's decision about an account that stays
as it is. Call it only with an id your server chose.

### Proving an e-mail on your own proof — `verifyEmail.proveFirst`

```ts
// Accepting an invitation: the token YOUR server mailed to the address proves the inbox.
const user = (await auth.findByEmail(invitation.email)) ?? (await auth.create({ email: invitation.email, name }));
const { proved } = await auth.verifyEmail.proveFirst(user); // 1. first: drops a squatter's password, factor, sessions
await auth.setPassword(user, body.password);                // 2. then the invitee's own password, if the type has one
const result = await auth.signInProven(user);               // 3. last: proveFirst revokes every session
```

Answers `FirstProof<User>` — `{ user, proved }`, exported. Applies **the
first proof of an e-mail** that `magicLink.confirm` and
`signInCode.confirm` apply, when the proof is the application's — an
invitation token it mailed to the address and the person followed. On every
type with an e-mail; `signInProven` alone proves nothing.

- **On an e-mail never proved, in one write**: marks it verified and drops
  the password and the second factor — active or waiting, with its recovery
  codes — and the avatar (`user.avatarRemoved` carries its `formerAvatarId`,
  so delete the image). It revokes every session and every API key and spends the reset links,
  second-factor challenges and what a session left waiting (an e-mail
  change, a link flow, a passkey registration, a step-up), before the write and after it, and sends
  `user.emailVerified`, then `user.passwordChanged` when a password was
  dropped and `user.secondFactorDisabled` when an active factor was.
  Answers `{ user, proved: true }`.
- **On an e-mail already proved, nothing**: no write, no event, no session
  revoked — `{ user, proved: false }`.
- **Sends nothing, counts nothing**: no e-mail, no token, no mail-throttle
  or sign-in-throttle count.
- **Refused as `signInProven` refuses**: an inactive user is
  `USER_INACTIVE`; a malformed id, an unknown one or one of another type is
  `NOT_FOUND`. A write landing between the read and the proof is
  retried once on a fresh read (`proved: false` when that write proved the
  e-mail); `VERSION_CONFLICT`, with nothing proved, when it changed the
  address or the retry conflicts too; an outage is `STORE_FAILED`.
- **The address you hold is checked.** Given a `User` (an object carrying
  the type's e-mail field), it compares that address, normalised as e-mails
  are, with the one it reads, on the first read and on the retry read:
  another address is `VERSION_CONFLICT` and nothing is proved. Given a bare
  id, or an object without the e-mail field, it proves the current address.
- **Privileged, and the order matters**: see *Traps*.

[E-mail flows](docs/guide/email-flows.md#proving-an-e-mail-on-your-own-proof--provefirst)
has the details; [sessions](docs/guide/sessions.md#accepting-an-invitation)
has the invitation route in full.

### Step-up — `stepUp` and `assertFresh`

```ts
import { assertFresh } from '@softistx/janus';

// A sensitive route asks for a recent proof: signed in, or confirmed since.
const current = await auth.authenticate(request);
if (current === null) return new Response(null, { status: 401 });
assertFresh(current.session, '10m'); // StepUpRequiredError, STEP_UP_REQUIRED (403), past ten minutes

// The client, told STEP_UP_REQUIRED, asks for a step-up:
const issued = await auth.stepUp.request(current.user);
if (issued.via === 'email') await sendMail(issued.email, `Confirm it is you: ${issued.code}`);
// …keeps issued.challenge, and sends it back with the code:
const session = await auth.stepUp.confirm(request, challenge, code); // authenticatedAt: now
```

A signed-in user proves again who they are before something a stolen
session should not do alone.

- **On every user type with an e-mail**, as `signInCode`. A type with no
  e-mail has no `stepUp`.
- **`request(user)` answers `via: 'email'`** — a six-digit `code` to send to
  `email` — or, for a user whose second factor is active, **`via:
  'secondFactor'`**: nothing to send, ask for their app's code. A step-up is
  never weaker than the sign-in the account asks for. One step-up is live
  per user; a challenge lives `'10m'` (`tokens.stepUp`).
- **`confirm(request, challenge, code)` stamps the session the request
  presents**: its `authenticatedAt` moves to now, and it is answered. It
  opens no session and hands out no token. Five attempts per challenge; an
  app's codes are also counted per user, five per 15-minute window, with
  `regenerateRecoveryCodes`. A request whose session is not a standing one
  of the challenge's user is `TOKEN_UNKNOWN`.
- **`assertFresh(session, maxAge, clock?)`** (also takes the principal of `authenticate(request, { apiKey: true })`: a key always throws with `reason: 'apiKey'`) reads `authenticatedAt` and
  nothing else: `STEP_UP_REQUIRED` (403) when it is `maxAge` old or more. A
  fresh sign-in is fresh too.

[The step-up guide](docs/guide/step-up.md) has the two requests, every
error, and the codes an app confirms.

### API keys — `apiKeys`

```ts
import { createMemoryApiKeys } from '@softistx/janus';

const auth = janus({
	user: User,
	password: { login: 'email' },
	store,
	hasher,
	apiKeys: { store: createMemoryApiKeys(), prefix: 'sl_', lifetimes: ['30d', '90d'] },
});

const current = await auth.authenticate(request); // a fresh session
if (current === null) return new Response(null, { status: 401 });
const { apiKey, token } = await auth.apiKeys.create(current, { name: 'CI', lifetime: '90d' });
const { items } = await auth.apiKeys.list(current.user);
const one = await auth.apiKeys.get(apiKey.id, { owner: current.user }); // ApiKey | null
await auth.apiKeys.revoke(apiKey.id, { owner: current.user });
```

Personal keys that act as their user. **Opt-in**: without the `apiKeys`
block there is no `auth.apiKeys`, in the type too. The token (`sl_…`) is shown
once and only its hash is stored; every key expires, from the `lifetimes` you
list; `create` needs a session fresh within `freshWithin` (`'10m'`) and
refuses past `maxActive` (`10`) keys with `API_KEY_LIMIT`. `resetPassword.confirm`
revokes the user's keys unless `revokeOnPasswordReset: false`, and always does
when the link proved the e-mail. The first proof of an e-mail (sign-in code,
sign-in link, `verifyEmail` with `firstProof`, `proveFirst`) revokes them too.
`create` refuses a user whose e-mail is not verified with `EMAIL_UNVERIFIED`
when the type holds an e-mail. A key is read from `Authorization: Bearer`
only, never from the cookie or `X-Session-Token`. `get(id, { owner })` reads one
key (`null` for an unknown id or another user's key): **without `owner` it is
not user-scoped, an administrator's read, never to be answered to a request
without checking `userId`**. A revoked or lapsed key is answered as it is.
`list(user, { bound })` filters on a bound object (`null`: the unbound keys).

Keys are accepted **only where you ask**. Without `apiKey: true`, a key-shaped
bearer answers `null`:

```ts
const principal = await auth.authenticate(request, { apiKey: true });
if (principal === null) return new Response(null, { status: 401 });
if (principal.via === 'apiKey') principal.apiKey.id; // principal.session is null
else principal.session.expiresAt;

assertFresh(principal, '10m'); // a key always throws STEP_UP_REQUIRED, reason 'apiKey'
```

A key is never fresh and renews nothing; `lastUsedAt` is written at most once
per `lastUsedEvery`; an outage is `STORE_FAILED`.

A key can carry `scopes` and be `bound` to one object; both come back on the
principal, and your route enforces them. `listBound`, `revokeAllBound`,
`expiring` and `markExpiryNotified` serve them and the expiry notices:

```ts
await auth.apiKeys.create(current, {
	name: 'Assistant',
	lifetime: '30d',
	scopes: ['tools:read'],
	bound: { type: 'workspace', id },
});
principal.scopes; // ['tools:read'] on a key principal, null on an unscoped key
await auth.apiKeys.revokeAllBound(user, { type: 'workspace', id }); // → how many
```

**Service keys** belong to an object, not to the user who made them, and may
never expire. With an `apiKeys.service` block (`authorize`, `authorizeSystem`, `maxActive`,
`maxGrace`) `auth.apiKeys` also has `createService`, `listOwned`, `revokeOwned`,
`updateOwned`, `rotateOwned` and `createServiceAsSystem`:

```ts
const owner = { type: 'workspace', id };
const made = await auth.apiKeys.createService(current, {
	name: 'Site', owner, scopes: ['mail:send'], lifetime: 'never',
});
// An exact end instead of a lifetime, not with it; your app checks its own window.
await auth.apiKeys.createService(current, {
	name: 'Partner', owner, scopes: ['mail:send'],
	expiresAt: new Date('2027-06-30T00:00:00Z'),
});
// From trusted server code (an operator command), with no member and no session.
// Refused (`API_KEY_REFUSED`) unless `service.authorizeSystem` allows it;
// `maxActive` and the input checks still apply.
await auth.apiKeys.createServiceAsSystem(
	{ actor: 'cli:provision' },
	{ name: 'Site', owner, scopes: ['mail:send'], lifetime: 'never' },
);
await auth.apiKeys.updateOwned(current, owner, made.apiKey.id, { name: 'Website' });
// A new token; the old one lives on for an hour, then stops. `grace` is capped
// by `service.maxGrace` (`'7d'`), and a key in grace counts against `maxActive`.
const { apiKey, token, previous } = await auth.apiKeys.rotateOwned(
	current, owner, made.apiKey.id, { lifetime: '90d', grace: '1h' },
);
// With neither `lifetime` nor `expiresAt`, the new key keeps the old key's end.
await auth.apiKeys.rotateOwned(current, owner, apiKey.id, { grace: '1h' });
const { items } = await auth.apiKeys.listOwned(owner);
await auth.apiKeys.revokeOwned(owner, apiKey.id);
```

[The API keys guide](docs/guide/api-keys.md) has every option and error.

### Invitations — `invitations`

```ts
import { createMemoryInvitations } from '@softistx/janus';

const auth = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store,
	hasher,
	invitations: {
		store: createMemoryInvitations(), // or createMongoInvitations(db), createDrizzleInvitations(db, { tables })
		create: (invitation) => ({ email: invitation.email, name: invitation.name }),
		// Runs before anything is written; `false` leaves the invitation pending (INVITATION_REFUSED).
		beforeAccept: async ({ invitation, user }) => {
			return directory.stillExists(invitation.email);
		},
		onAccepted: async ({ invitation, user }) => {
			await memberships.add({ scope: invitation.scope, userId: user.id, role: invitation.role });
		},
	},
});

// The inviter's session; whether they may invite into this scope is yours to check.
const { invitation, code } = await auth.invitations.issue({
	scope: 'school-1', email: 'ada@example.com', name: 'Ada', role: 'teacher', invitedBy: current.user,
	ref: person.id, // optional: an opaque reference to your own record (1 to 100 characters)
	// type: 'guardian', // required when `invitations.type` lists several user types
});

// From a script or a migration, with no user to be the inviter: the system issues it.
await auth.invitations.issue({ scope: 'school-1', email: 'root@example.com', name: 'Root', role: 'admin', invitedBy: null });
// invitation.invitedBy is null, and so is the `invitedBy` of its events
// put `code` in the e-mail's link now (@softistx/janus-mail: mail.invitation); it is never readable again

await auth.invitations.resend({ id: invitation.id, scope: 'school-1' }); // { invitation, code }: a new code
await auth.invitations.revoke({
	id: invitation.id, scope: 'school-1',
	by: current.user.id, // optional: who acted, kept as revokedBy / resentBy
}); // takes it back
const { items, nextCursor } = await auth.invitations.list('school-1', { status: 'pending' });
// Filter on `role` and `ref`, newest first, and count (same filters, no paging):
await auth.invitations.list('school-1', { ref: person.id, order: 'desc' });
const pending = await auth.invitations.count('school-1', { status: 'pending' });
// Leave lapsed ones out ('exclude': pending past expiresAt; every other record stays),
// or keep only them ('only'); list and count take it, and a cursor is bound to it:
const live = await auth.invitations.list('school-1', { lapsed: 'exclude' });
const lapsedTotal = await auth.invitations.count('school-1', { lapsed: 'only' });
// One invitation by id: one store read; `null` when it is absent from that scope.
const one = await auth.invitations.get({ id: invitation.id, scope: 'school-1' });

// Moving from an older system: copy its history in (no mail, no code, no event), dry run first.
const report = await auth.invitations.importHistory(
	[{ key: 'inv-42', scope: 'school-1', email: 'ada@example.com', name: 'Ada', role: 'teacher',
	   status: 'accepted', createdAt, acceptedAt, acceptedBy: ada.id }],
	{ dryRun: true },
); // { dryRun, inserted, present, refused, items: [{ key, id, outcome, reason? }] }

// The invitee's page: preview on GET (spends nothing), accept on POST.
const shown = await auth.invitations.preview(code); // { id, scope, email, name, role, locale, type, expiresAt, needsPassword }
const accepted = await auth.invitations.accept({ code, password });
// Already signed in: no password, no new session; `onAccepted` is the join, and its failure frees the code
await auth.invitations.acceptAs({ code, user: viewer.user }); // `viewer` from the session, never the body
if (accepted.status === 'signedIn') accepted.token; // put it in the cookie
else if (accepted.status === 'secondFactor') accepted.challenge; // a second factor to prove first, as for any sign-in
else if (accepted.status === 'signIn') redirect('/sign-in'); // the address already had a proved account
```

Inviting somebody into a scope (an organization of yours) with a role of yours.
**Opt-in**: without the `invitations` block there is no `auth.invitations`, in
the type too, and the user type must have an e-mail and either no password (the
invitee is signed in with the link) or a password whose login is that e-mail.
`type` can be a **list** of user types (`type: ['staff', 'guardian']`), each
invitation issued for one (`issue({ type })`, answered as `invitation.type`;
list first the type older invitations were issued for).
The code is 32 random bytes shown once, only its sha256 is stored, and
it is good for `lifetime` (`'7d'`). One pending invitation per scope and
address: issuing again revokes the old link (of concurrent issues exactly one wins; the others throw `INVITATION_PENDING`). `accept` claims the invitation
first (of two concurrent accepts one wins), then creates the user with the
e-mail proved and the chosen password, or, for an e-mail never proved, proves it
(which drops the old password, second factor, avatar and sessions), or, for a proved
account, leaves it alone and answers `signIn`. `onAccepted` then adds the user
to the scope; if it throws, the invitation is released and the retry answers
`signIn`. Events (`invitation.issued`, `resent`, `revoked`, `accepted`) go to
`invitations.events` and never carry the address or the code.

`importHistory` takes at most 1000 records per call and is **idempotent by
(`scope`, `key`)**: the id is derived from them, so a re-run reports the records
`present`. Accepted, revoked and lapsed pending records are imported; a live
pending one is refused (`live-pending`: issue it), and so is one whose scope and
address already hold a pending invitation (`pending-held`). **An imported
record has no usable code**: it is listed and counted, never previewed or
accepted. Concurrent runs may both report `inserted`. With
`@softistx/janus-mongo`, keep the history past its TTL with the sync's
`keepAccepted`, `keepRevoked` and `keepLapsed`; `deleteExpiredInvitations` of
`@softistx/janus-drizzle` deletes every status, so do not call it unscoped.
[Migrating invitations](docs/guide/migrating-invitations.md) walks through it.

Traps: **authorise the inviter yourself**; **rate-limit `preview` and `accept`**,
janus does not; **a GET on the accept page must spend nothing**, mail scanners
open links; **the accept page must handle `signIn`**, after an error too; and
`INVITATION_INVALID` is one code for an unknown, accepted, revoked and lapsed
code, with `error.reason` (`unknown`, `expired`, `accepted`, `revoked`). [The invitations guide](docs/guide/invitations.md) has every option, the
e-mail recipe and every error.

### Devices — `devices`

```ts
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';

const auth = janus({
	user: z.object({ email: z.email() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	devices: { keys: [{ id: '2026-09', key: process.env.DEVICES_KEY ?? '' }] }, // openssl rand -base64 32
});

// `cookie`: the device cookie the request carries — string | undefined
const signedIn = await auth.signIn({ email, password }, { device: cookie ?? null });
// { status: 'signedIn', user, session, token, newDevice, deviceToken }
// keep signedIn.deviceToken in a long-lived HttpOnly cookie; newDevice: true sent user.newDeviceSignedIn
```

A sign-in from a device the user had not signed in from is told apart, so
you can tell the user. **Nothing is stored**: the client keeps a device
token janus signs, and presents it at its next sign-in.

- **`{ device }` is the last argument** of `signUp`, `signIn`,
  `secondFactor.confirm`, `secondFactor.recover`, `signInCode.confirm` and
  `magicLink.confirm` — a `SignInOptions`: the token the client holds, or
  `null` when it holds none. **Absent, the call is not tracked**:
  `newDevice: false`, `deviceToken: null`, no event.
- **Every answer that opens a session carries `newDevice` and
  `deviceToken`.** `signUp` mints the first token and is never new. A
  malformed, forged or another user's token is a new device, never an error.
- **`user.newDeviceSignedIn`** is sent for a new device, once the sign-in is
  complete, with the new session's `sessionId`.
- **`devices: { keys }`** — a `DevicesConfig` — wires it; the keys take
  `secondFactor.keys`' format. The first signs,
  every one checks: a token signed by an older key is known, and handed back
  signed with the first. **Removing a key is the only way to forget devices,
  and it forgets every device that key signed.**

[`@softistx/janus-mail`](https://github.com/softistx/janus/tree/develop/packages/janus-mail)'s
`newSignIn` sends the notice, and
[`@softistx/janus-hono`](https://github.com/softistx/janus/tree/develop/packages/janus-hono)'s
`deviceOf` and `sendSession` keep the cookie.
`@softistx/janus` itself exports the cookie they share: `deviceFromCookieHeader(header, options?)`
answers the token a `Cookie` header holds (or `null`), `deviceCookie(token, options?)` the
`Set-Cookie` value that sets it, with `DEVICE_COOKIE` (`'janus-device'`) and `DeviceCookieOptions`:

```ts
headers.append('Set-Cookie', deviceCookie(signedIn.deviceToken)); // 400 days, HttpOnly, Secure, Lax
const device = deviceFromCookieHeader(request.headers.get('cookie')); // string | null
```

[The devices guide](docs/guide/devices.md) has the cookie, the second
factor, the e-mail, key rotation, every error and a test.

### Avatars — `avatar`

Janus stores **only the id** your application chose for a user's avatar —
never the image. Upload the bytes to your own storage under a **fresh id**,
then point the user at it:

```ts
const auth = janus({
	...config,
	// Once the record points at the new image, delete the one it let go.
	async events(event) {
		if (
			(event.type === 'user.avatarChanged' || event.type === 'user.avatarRemoved') &&
			event.formerAvatarId != null
		) {
			await store.remove({ imageId: event.formerAvatarId });
		}
	},
});

const id = crypto.randomUUID();                    // a fresh id for every upload
await store.replace({ imageId: id }, bytes);        // the bytes first …
const user = await auth.avatar.set(userId, { id }); // … then the record
user.avatar; // { id, updatedAt }

await auth.avatar.remove(userId); // user.avatar is null
```

`store` is your image storage (`store.replace`, `store.remove` and
`store.bytes` are the names [the guide](docs/guide/avatars.md) uses). `avatar`
is on every user type: `auth.avatar` in the single-type form, `auth.patient.avatar`
with several types, and with several types at the root too — `auth.avatar.set(userId,
{ id })` finds the user's type from the record, for a page that holds only an
id. Its type is `AvatarApi`, and `user.avatar` is a `UserAvatar | null`. The user comes back as `user.avatar`, from `get`, `find`, `getUser` and
`findUser` alike.

| Call | Does | Rejects with |
| --- | --- | --- |
| `avatar.set(user, { id }, { ifVersion? })` | writes `{ id, updatedAt: now }` and answers the user; the id the user already has writes and sends nothing; else sends `user.avatarChanged` with `formerAvatarId` | `AVATAR_ID_INVALID` before anything is read, `NOT_FOUND`, `VERSION_CONFLICT` |
| `avatar.remove(user, { ifVersion? })` | writes `null` and answers the user; a user with none writes and sends nothing; else sends `user.avatarRemoved` with `formerAvatarId` | `NOT_FOUND`, `VERSION_CONFLICT` |

The `id` is a non-empty string of at most 512 characters that every store can keep; janus never parses
it. The name `avatar` can no longer name a user type. The routes around it —
upload, remove, a proxy that streams the image behind your session, and who
may see it — are in [the avatars guide](docs/guide/avatars.md).

### Social sign-in — `social`

```ts
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher, type SocialProvider } from '@softistx/janus';

declare const google: SocialProvider; // a provider: yours, or the ready-made package (see the guide)

const auth = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	social: {
		providers: { google },
		signUp: (profile) => ({ email: profile.email ?? '', name: profile.name ?? 'Unnamed' }), // omit it: a stranger is SIGN_UP_DISABLED
	},
});

// GET /auth/google — send the visitor to the provider, with the flow in an HttpOnly cookie
const start = await auth.social.start({ provider: 'google', returnTo: '/dashboard' });
const redirect = new Headers({ location: start.url });
redirect.append('set-cookie', start.setCookie);

// GET /auth/google/callback — the provider sends the visitor back
const flow = (request.headers.get('cookie') ?? '').match(/(?:^|; )(?:__Host-)?janus-social-flow=([^;]*)/)?.[1] ?? '';
const done = await auth.social.complete({ callback: new URL(request.url).searchParams, flow });
const headers = new Headers({ location: done.returnTo ?? '/' });
headers.append('set-cookie', auth.social.cookie.clear()); // the flow is spent: clear its cookie
if (done.status === 'signedIn') headers.append('set-cookie', auth.cookie.serialize(done.token, done.session));
// done.status 'secondFactor': keep done.challenge, then auth.secondFactor.confirm

// Linking another account to a signed-in user, behind a fresh session
const current = await auth.authenticate(request); // Authenticated | null
if (current !== null) {
	await auth.social.link(current, { provider: 'google', returnTo: '/settings' }); // answers like start: redirect, with its setCookie
	// … the callback: auth.social.complete({ callback, flow, current }) → { status: 'linked', link, … }
}

await auth.social.list(user);                                       // SocialLink[], oldest first
await auth.social.unlink(user, { provider: 'google', accountId });  // true | false; LAST_SIGN_IN_METHOD when it is the only way in
await auth.social.countLinks({ provider: 'google' });               // accounts linked through one provider, in the store's partition; 0 for none
isReturnTo('/billing');                                             // true; false for '//x', '/.//x', 'https://x': the check start() applies, to run again before a redirect
```

The core does **no HTTP and knows no protocol**: a provider is an object with
two calls, `authorizationUrl` and `exchange`, the `SocialProvider` interface.
Ready-made providers (Google, GitHub, Microsoft, any OpenID Connect or OAuth 2.0
one) come in `@softistx/janus-social`; to write your own, implement the
interface (the guide has a skeleton and a fake for tests). `state`, `nonce` and the PKCE verifier are derived from a secret the
core keeps, so the provider only checks them.

```ts
interface SocialFlowStart { readonly url: string; readonly flow: string; readonly expiresAt: Date; readonly setCookie: string }
type SocialCompleted<U, Challenge extends SecondFactorRequired = SecondFactorRequired> =
	| (SignedIn<U> & { provider: string; created: boolean; linked: boolean; replaced: boolean; profile: SocialProfileClaims; returnTo: string | null; stepUp: SocialStepUpProof | null })
	| (Challenge & { provider: string; returnTo: string | null; stepUp: SocialStepUpProof | null })
	| SocialLinked<U>;
interface SocialLinked<U> { status: 'linked'; user: U; link: SocialLink; profile: SocialProfileClaims; returnTo: string | null; stepUp: SocialStepUpProof | null }
interface SocialStepUpProof { acrValues: readonly string[] | null; maxAge: number | null; acr: string | null; authTime: Date | null }
interface SocialLink { provider: string; accountId: string; email: string | null; linkedAt: Date }
interface SocialProfileClaims { readonly name?: string; readonly picture?: string }
```

- **`social: { providers?, resolveProvider?, signUp?, unverifiedHolder?, freshWithin? }`** (one of `providers` and `resolveProvider` required) on a user type
  (`users: { patient: { schema, social } }` for several). `providers` maps the
  application's name for each provider (lowercase letters, digits and `-`,
  starting with a letter, at most 32) to its `SocialProvider`. `resolveProvider(name)` (`SocialProviderResolver`, answering `Promise<SocialProvider | null>`)
  looks up a provider kept outside the configuration, at `start`, `link` and
  `complete`: a name in `providers` (of any user type) wins, a name that fails the pattern never
  reaches it, `null` is `SOCIAL_PROVIDER_UNKNOWN`, a throw propagates untouched
  (see the social guide). `providers` may then be left out. `signUp(profile)`
  answers the fields of a new user, whose e-mail must be the provider's; absent or
  `false`, a stranger is refused. `unverifiedHolder` (`'refuse'`, `'replace'`
  or a `SocialUnverifiedHolder`, `(holder, profile) => 'refuse' | 'replace'`;
  `'refuse'` when absent) decides
  what a provider-verified sign-in does with a user who holds the e-mail and
  never proved it: see the trap below. `freshWithin` (`'10m'`) is how recent the
  session must be to `link`. `tokens: { socialFlow }` (`'10m'`) is how long a
  flow waits for its callback. The store needs the `socialLinks` slot.
- **The provider's profile (`profile`)** is on the `signedIn` and `linked` answers of
  `social.complete`, and on the `user.socialLinked` event: `{ name?, picture? }`, each
  present only when the provider sent it **and** it passes a check. `picture` must be
  an absolute `https:` URL of at most 2048 characters (an `http:`, `javascript:`,
  `data:` or relative value is dropped), `name` a non-blank string of at most 256.
  It is data, never a trust signal: the core fetches nothing and stores nothing, so
  an application that wants the picture as the user's avatar downloads it into its
  own storage and calls `avatar.set` (recipe:
  [the provider's picture as the avatar](docs/guide/avatars.md#use-the-providers-picture-as-the-users-avatar)).
  A `secondFactor` challenge carries no profile: no session exists yet.
- **`social.start`** answers `{ url, flow, expiresAt, setCookie }`; `type` is
  needed only when several user types configure `social`. `returnTo` must be a
  path of your site, else `RETURN_TO_INVALID`. `stepUp: { acrValues?, maxAge? }`
  (also on `social.link`) asks the provider for a stronger or more recent
  sign-in on this flow: the provider opts in with `supportsStepUp` (else a
  `TypeError`), the core checks the `acr` and `authTime` the identity reports
  on its own clock, and a flow that does not prove it is
  `SOCIAL_STEP_UP_UNMET`. Every `social.complete` answer carries `stepUp`: the
  proof, or `null` for a plain flow. See
  [step-up per request](docs/guide/social.md#step-up-per-request).
- **Writing a provider that supports it**: set `SocialProvider.supportsStepUp`,
  read `flow.stepUp` (`SocialStepUpRequest | null`) on `authorizationUrl` and
  `exchange`, and report `SocialIdentity.acr` / `authTime`; the option type is
  `SocialStepUp`. Details in [the guide](docs/guide/social.md#step-up-per-request).
- **Putting the provider's proof in the session**: set `SocialProvider.federatedAmr`
  (`{ acr?, amr? }`, upstream value to RFC 8176 methods, fixed by your configuration) and report
  `SocialIdentity.acr` / `amr`; the session's `amr` then holds `fed` and what the mapping grants.
  See [the guide](docs/guide/social.md#recording-the-providers-proof-in-the-session-federatedamr).
- **Skipping the second factor on a provider's word**: `SocialProvider.satisfiesSecondFactor: true` (off by
  default) opens the session with no challenge when the mapping granted a multi-factor `amr` for that
  sign-in, only for a link that already existed; the first link by e-mail is always challenged.
  See [the guide](docs/guide/social.md#skipping-the-second-factor-on-a-providers-word).
- **`social.complete({ callback, flow, current?, purpose? }, options?)`** takes the
  callback's query parameters and the cookie's value (`purpose`: `'signIn'` or
  `'link'`, the kind of flow the endpoint accepts, else `FLOW_PURPOSE_MISMATCH`;
  see [social sign-in](docs/guide/social.md)), and answers
  `signedIn` (`created`: a user was made; `linked`: this call linked the
  account; `replaced`: an unverified holder of the e-mail was taken over,
  `social.unverifiedHolder`), `secondFactor` (a challenge; same as `signIn`) or `linked`. It takes
  the `SignInOptions` of every sign-in (`device`).
- **Refusals**: `FLOW_EXPIRED`, `FLOW_MISMATCH`, `FLOW_PURPOSE_MISMATCH`,
  `RETURN_TO_INVALID`, `PROVIDER_ERROR`, `SOCIAL_PROVIDER_UNKNOWN`, `SOCIAL_STEP_UP_UNMET`, `SIGN_UP_DISABLED`,
  `EMAIL_NOT_VERIFIED_FOR_LINK`, `SOCIAL_ACCOUNT_TAKEN`, `LAST_SIGN_IN_METHOD`
  (all `SocialError`), and `EMAIL_UNVERIFIED`, `USER_INACTIVE` and
  `STEP_UP_REQUIRED` from the existing classes. See [Errors](#errors).
- **Events**: `user.socialLinked` and `user.socialUnlinked`, carrying
  `provider`.
- **Rate-limit the start route.** `social.start` is anonymous and writes a
  token per request, so anyone can fill the token store. Put a rate limit in
  front of it, for example with `@softistx/redis`.

[The social sign-in guide](docs/guide/social.md) has every case, the second
factor, writing a provider, and a test with a fake one.

### User events — `events`

```ts
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher, type UserEvent } from '@softistx/janus';

const auth = janus({
	user: z.object({ email: z.email() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	async events(event: UserEvent) {
		// { id, type: 'user.created', occurredAt, userId, userType }
		await queue.add(event.type, event, { jobId: event.id }); // deliver it once
	},
});

await auth.signUp({ email, password }); // the listener has the event before this answers
```

`janus({ events })` hears what happened to a user, once it is written:

| `type` | Sent by |
| --- | --- |
| `user.created` | `create` (under the id given, when there is one), `signUp` |
| `user.emailVerified` | `verifyEmail.confirm` (with `{ firstProof: true }` it also drops a squatter's password and factor, like the next), `verifyEmail.proveFirst` and `setEmailVerified` (turning the flag on); `changeEmail.confirm`, `resetPassword.confirm`, `magicLink.confirm` and `signInCode.confirm`, whose link or code proves the e-mail too; `social.complete` replacing an unverified holder (`social.unverifiedHolder`), whose provider does — never for an e-mail already verified |
| `user.passwordReset` | `resetPassword.confirm` |
| `user.passwordChanged` | `changePassword`, `setPassword` (`first: true` when the user had no password before — skip the "changed" notice); `signInCode.confirm`, `magicLink.confirm`, `verifyEmail.proveFirst` and `social.complete` replacing an unverified holder (`social.unverifiedHolder`) when their first proof of the e-mail dropped a password — never a reset, which is `user.passwordReset` alone |
| `user.phoneVerified` | `phoneCode.confirm`, the first time a code sent to the user's current number is confirmed; its first proof drops what `user.passwordChanged`, `user.secondFactorDisabled`, `user.avatarRemoved` and `user.apiKeyRevoked` report, after it. Never for a user the code signed up |
| `user.emailChanged` | `update` and `changeEmail.confirm`, when they changed the e-mail — carrying `formerEmail`, the address before (`null` for none) |
| `user.phoneChanged` | `update` and `changePhone.confirm`, when they changed the phone number — carrying `formerPhone`, the number before (`null` for none) |
| `user.secondFactorEnabled` | `secondFactor.activate`, once the factor is active — not `enroll`, which leaves it waiting |
| `user.secondFactorDisabled` | `secondFactor.disable`, when it removed an active factor; `signInCode.confirm`, `magicLink.confirm`, `verifyEmail.proveFirst` and `social.complete` replacing an unverified holder (`social.unverifiedHolder`) when their first proof of the e-mail removed one, after `user.emailVerified` and any `user.passwordChanged` — never for a user who had none, or one still waiting |
| `user.recoveryCodesRegenerated` | `secondFactor.regenerateRecoveryCodes` — not `activate`, whose codes come with `user.secondFactorEnabled` |
| `user.recoveryCodeUsed` | `secondFactor.recover`, once the recovery code is spent: a sign-in without the user's phone |
| `user.newDeviceSignedIn` | `signIn`, `secondFactor.confirm`, `secondFactor.recover`, `signInCode.confirm` and `magicLink.confirm`, given a `device` its token did not prove, once the sign-in is complete — carrying `sessionId`, the new session's. Never `signUp`, nor a call given no device |
| `user.avatarChanged` | `avatar.set`, when it wrote a different id — carrying `formerAvatarId`, the id replaced (`null` for a first avatar) |
| `user.avatarRemoved` | `avatar.remove`, when the user had one — carrying `formerAvatarId` |
| `user.socialLinked` | `social.complete`, when it linked an account: a link flow, a user matched by a verified e-mail, or the user a social sign-up created — carrying `provider` and `profile` (in the process only). Not for an account already linked to that user |
| `user.socialUnlinked` | `social.unlink`, when it deleted a link; `social.complete` replacing an unverified holder (`social.unverifiedHolder`), once per link it deleted; `social.complete` linking, taking back a link written as the e-mail was proved — carrying `provider` |
| `user.passkeyAdded` | `passkeys.register`, once the passkey is stored — carrying `passkey: { credentialId, name }` |
| `user.passkeyRemoved` | `passkeys.remove`, when it deleted a passkey; `secondFactor.disable`, once per passkey it removed with the factor — carrying `passkey` |
| `user.passkeyCloneSuspected` | `secondFactor.confirmPasskey` or `stepUp.confirmPasskey`, when an assertion's counter did not move forward (both counters non-zero) — carrying `passkey`; the call is refused and the passkey stays active |
| `user.apiKeyCreated` | `apiKeys.create`, once the key is stored |
| `user.apiKeyRevoked` | every call that revoked keys (`apiKeys.revoke`, `revokeAll`, `revokeAllBound`, a password reset, the first proof of an e-mail) — **one event per call**, carrying `count`; none when it revoked nothing |
| `user.credentialsCopied` | `copyCredentials`, on the target user, once per run that copied something — carrying `credentials`, the report (states and counts, no secret; in the process only); none for a run that copied nothing |
| `user.deleted` | `delete`, once — a replay that deletes nobody sends nothing |

- **The user is named by id, and nothing else**: no login, no field, no
  password, no token. Whoever receives the event reads the rest from where it
  is kept, if they may. Five exceptions: `user.phoneChanged` carries
  `formerPhone`, the number it replaced; `user.emailChanged` carries
  `formerEmail`, which nothing keeps once the write landed, so a notice can
  reach the inbox the account just left; `user.newDeviceSignedIn`
  carries `sessionId`, the session the new device holds; the two avatar
  events carry `formerAvatarId`, the image the write let go; and the two social
  events carry `provider`, the application's name for it — never the account's id.
  `@softistx/janus-webhooks` posts none of them.
- **Each event has an `id` of its own**, a UUIDv7: the key to deliver it once.
- **The listener runs after the write, and is awaited** before the
  flow answers, so a durable queue has the event by then. `occurredAt` is the
  write's own time. A refused flow sends nothing.
- **Typed**: `events` is a `UserEventListener`; `UserEventType` is the closed
  union of the twenty-three types, so a `switch` on `event.type` is exhaustive —
  and a new type, like the two recovery-code ones in 0.10, the two change
  ones in 0.14, `user.newDeviceSignedIn` in 0.17, the two avatar ones in 0.29 or
  the two social ones in 0.38,
  breaks it until handled.
- **A listener that throws fails no flow** — the write happened. It is a
  `JANUS_EVENT_FAILED` warning naming the event's type, its id and the user's
  id, never the failure's message.

To tell the user their password or e-mail changed, their second factor was
turned on or off, that a recovery code was used, or that a new device signed
in, send
[`@softistx/janus-mail`](https://github.com/softistx/janus/tree/develop/packages/janus-mail)'s notice
from the listener — or from a queue it feeds:

```ts
// `mail` is janusMail({ … }), and the user schema holds a name and a locale.
async events(event) {
	if (event.type === 'user.emailChanged' && event.formerEmail != null) {
		const user = await auth.get(event.userId);
		// To the former address: the new one belongs to whoever changed it.
		await mail.emailChanged({ name: user.name, locale: user.locale, formerEmail: event.formerEmail, newEmail: user.email });
	}
	if (event.type === 'user.secondFactorDisabled') {
		const user = await auth.get(event.userId);
		await mail.twoFactorDisabled({ name: user.name, locale: user.locale, email: user.email });
	}
	if (event.type === 'user.recoveryCodeUsed') {
		const user = await auth.get(event.userId);
		const recoveryCodesLeft = await auth.secondFactor.recoveryCodesLeft(user); // the event has the id only
		if (recoveryCodesLeft === null) return; // the factor was turned off since
		const when = new Intl.DateTimeFormat(user.locale, { dateStyle: 'long', timeStyle: 'short', timeZone }).format(
			event.occurredAt,
		); // timeZone: the user's, from your own data
		await mail.recoveryCodeUsed({ name: user.name, locale: user.locale, email: user.email }, { when, recoveryCodesLeft });
	}
},
```

To post them as signed webhooks:
[`@softistx/janus-webhooks`](https://github.com/softistx/janus/tree/develop/packages/janus-webhooks).
[The user events guide](docs/guide/events.md) has the listener, the twenty-three
types, mail for a recovery code used or a password or e-mail changed, what a failure costs, and a test.

### Permissions — `@softistx/janus/permissions`

```ts
import { defineModel, fromField, when, permissions, createMemoryRelations } from '@softistx/janus/permissions';

export const model = defineModel({
	subjects: clinic.types, // 'patient' | 'staff': a user type is a subject type
	types: {
		team: {
			related: { members: ['staff', 'team#members'], leads: ['staff'] },
			permits: { manage: ['leads'], view: ['members', 'manage'] },
		},
		record: {
			related: {
				doctors: fromField('doctorId', 'staff', { lookup: (staffId) => db.records.idsByDoctor(staffId) }),
				patients: fromField('patientId', 'patient', { lookup: (patientId) => db.records.idsByPatient(patientId) }),
				teams: ['team'],
			},
			permits: {
				view: ['doctors', 'patients', 'teams->view'],
				review: ['teams->leads'],
				edit: [when('doctors', (ctx: { onShift: boolean }) => ctx.onShift)],
			},
		},
	},
});

// staff: a user from clinic.staff; record: a row carrying doctorId and patientId.
const access = permissions({ model, store: createMemoryRelations() });
await access.grant({ type: 'team', id: 't1' }, 'members', staff);
await access.can(staff, 'edit', { type: 'record', ...record }, { ctx: { onShift } }); // boolean
await access.list(staff, 'view', 'record', { limit: 50 });                        // CursorPage<string>; view reaches no condition
await access.revoke({ type: 'team', id: 't1' }, 'members', staff);               // idempotent
```

Zanzibar's model — relations between objects and subjects, permissions
computed from them — **without its infrastructure**: the tuples live in your
database, so a read follows a write and there is nothing to cache or to
sequence. An object type declares its relations under `related` and its
permissions under `permits` — Keto's words — and relation names are plural by convention (`defineModel`
does not enforce it).
Subject sets (`'team#members'`), arrows (`'teams->view'`: whoever can view one
of the record's teams; `'teams->leads'`: whoever leads one) and permissions
naming permissions are Zanzibar's. Two things are not:

- **`fromField`** reads a relation from the object's own data — a record's
  `doctorId` — instead of a tuple kept in sync with it. `can()` is given the
  object, and the compiler requires every field a `fromField` of its type
  reads. `list()` cannot read a field of objects it has not found, so it asks
  the `lookup`;
- **`when`** puts a condition written in TypeScript on a rule. Its `ctx` is
  what `can()` and `list()` then require — and only for the permissions whose
  rules reach it.

**A denial is `false`, a failure throws.** A relation store that cannot answer
is `STORE_FAILED`; a walk that crosses more than `maxDepth` relations (`25`) is
`PERMISSION_DEPTH`. Neither is ever `false`, which would deny everybody
everything during an outage and say nothing. A cycle in the data — a team
member of itself — is cut, and is not an error. `null` is anonymous: `false`,
or an empty page, before any store call.

**Everything is typed from the model.** A relation naming a type that does not
exist, a rule naming nothing, an arrow to a permission its target lacks, a
permission asked of the wrong type, an object missing a field, a missing
`ctx`, a `grant` of a relation read from a field or to a holder it does not
admit, a subject set naming a relation its type lacks or a user type not
declared under `types`, a `list()` through a `fromField` without a `lookup`: each is a compile
error, on the offending argument. So are the keys before 0.2, `relations` and
`permissions`: the error names the new one — `team.relations is now related:
rename the key` — and `defineModel` refuses them the same way at run time. `defineModel` refuses with a `TypeError`
what only running it can see: names that are not camelCase, a permission that
reaches itself without crossing a relation, a subject set or an arrow that
would have to read another object's field.

**A function of your own around `can()`** refuses the same mistakes through
`Can<C>`, its signature, and `CheckArgs<C, T, P>`, its options argument —
`ctx` required exactly when a `when` is reachable. Declare `T` and `P`
`const`, or the permission widens and the `ctx` requirement is lost; the
[permissions guide](docs/guide/permissions.md#a-function-of-your-own-around-can)
has the example.

**Sync a relation to a wanted list with `replace`.** When the application
holds the list a group's members should match, `replace(object, relation,
subjects)` adds the missing holders and removes the others in one write, and
answers the tuples added and the tuples removed:

```ts
const wanted = await db.staff.membersOf('cardiology');   // your own source of truth
const { added, removed } = await access.replace({ type: 'team', id: 'cardiology' }, 'members', wanted);   // RelationTuple[] each
await access.replace({ type: 'team', id: 'cardiology' }, 'members', []);   // empties the group
```

The subjects are typed as `grant`'s is, as an array, and every one is checked
before anything is read, so a refusal writes nothing. Duplicates count once,
holders already right are not written (no write at all when nothing changes),
and a subject set is not its entity. Other relations and objects are untouched.
**Two concurrent `replace` calls on one object and relation are not
serialised**: each reads, then writes its diff, so the result can hold the
union of both adds — serialise them yourself when one must win. A relation
store must answer every holder of a relation to `findEntities` and
`findSubjectSets`, since `replace` reads them all; the
[permissions guide](docs/guide/permissions.md#replace) has the details.

To list who holds a relation, by pages and with a search, use `holders` — the
`@softistx/janus-mongo` and `@softistx/janus-drizzle` stores page it in the database:

```ts
const page = await access.holders({ type: 'platform', id: 'main' }, 'admins', { first: 20, search: 'ada' });
const next = await access.holders({ type: 'platform', id: 'main' }, 'admins', { first: 20, after: page.nextCursor });
```

A filter on what the relation store cannot see is `matches` (one holder) or
`matchesMany` (a batch of up to 100, so one user query per page); a call looks
at most `scanLimit` holders (500 by default), then answers what it kept with a
`nextCursor` to resume, so a page can hold fewer than `first`. Follow
`nextCursor` until it is `null`.

```ts
const page = await access.holders(platform, 'admins', {
  first: 20,
  scanLimit: 200,
  matchesMany: async (hs) => {
    const found = await users.findMany(hs.map((h) => h.id));
    return hs.map((h) => found.some((u) => u.id === h.id && u.active));
  },
});
```

The [permissions guide](docs/guide/permissions.md#holders) has the options.

**A user type may also be an object type**: declare `staff` under `types`, and
a staff member is an object too — who may edit them is a relation on them. See
[permissions on a user](docs/guide/permissions.md#permissions-on-a-user).

**Wire the relation store into `janus()` too** — `janus({ …, relations })` —
and deleting a user deletes every tuple naming them. Deleting an object's
tuples is `store.deleteEntity({ type, id })`, from your own code.

The port is `RelationStore`: six methods answering one-hop questions about
stored tuples (`write`, `has`, `findSubjectSets`, `findEntities`,
`findObjects`, `deleteEntity`). The traversal is the core's, written once.

### Testing — `@softistx/janus/testing`

```ts
import { totpCode } from '@softistx/janus/testing';

// `auth` is your janus({ secondFactor, clock }) under test, `user` a signed-up
// user, `clock` the fixedClock you passed to janus().
const { secret } = await auth.secondFactor.enroll(user);
await auth.secondFactor.activate(user, totpCode(secret, clock.now()));
```

`totpCode(secret, at?)` is RFC 6238 as an authenticator app computes it
(HMAC-SHA-1, six digits, thirty seconds); `at` defaults to now. A secret that
is not base32, or an invalid `at`, throws a `TypeError`. The
[second-factor guide](docs/guide/second-factor.md#in-a-test) has a full test.

### Conformance — `@softistx/janus/conformance`

If you write an adapter, you run this suite against it:

```ts
import { describe, it } from 'bun:test';
import { describeJanusStores } from '@softistx/janus/conformance';

describeJanusStores({
	name: 'my adapter',
	runner: { describe, it },
	harness: {
		async open() {
			const db = await freshDatabase(); // one per case, never shared
			return {
				stores: myStores(db),
				faults: { fail: (slot, method) => db.failNext(method) },
				close: () => db.drop(),
			};
		},
	},
});
```

There are 110 cases. They cover:
- round-trip, byte for byte — including every edge character the core lets
  through (control characters, U+FFFF, a surrogate pair);
- uniqueness, as a constraint: of twenty concurrent inserts of one login,
  exactly one is accepted — and a login is unique per user type; the refusal
  carries the login in `error.login`, never in its message;
- versions: a refused update writes nothing;
- **omission**, named after the Kratos `PUT` trap;
- pagination;
- sessions: `reauthenticateSession` raises `authenticatedAt` (and merges `amr` only when given, racing writes included) and nothing else,
  and never brings back a revoked session, even one revoked at the same
  moment; `revokeUserSessions` with `issuedBefore` revokes only the sessions
  created strictly before the cut-off (one created at it stands), with or
  without an `except`;
- one-time tokens (a second-factor challenge keeps its optional `amr`): a token of every kind the port names is stored, counted
  and spent — a `CHECK` or an enum that forgot `stepUp`, `magicLink`, `changeEmail`, `socialFlow` or `passkeyRegistration` fails
  here — and neither a step-up nor a sign-in link is ever counted, spent nor
  answered as a sign-in code, nor an e-mail change as a verification; of twenty
  concurrent redemptions, exactly one succeeds; of twenty concurrent
  `countAttempt` calls, each answers a distinct count, and none is counted
  once a racing redemption spent the token;
- spending a user's tokens of one kind — `spendUserTokens` — spends only the
  unspent ones of that user and kind, spares the one named by `except`, and
  never spends the same token as a racing redemption;
- a second-factor challenge, whose address is `''`, kept, counted and spent;
- a user's second factor: round-trip, kept by a patch that does not name it,
  removed by one that names `null`;
- deletion: a user's logins are freed, and every session and token of theirs
  goes, with a replay answering `false` or `0` rather than failing;
- the optional `users.findUsers`: each stored user once, whatever its type, an
  id nobody holds left out, and `[]` — never `null` — when nobody holds any;
- the optional `tokens.deleteExpiredTokens`: lapsed tokens deleted, spent or
  not, and a token one millisecond short of lapsing kept, still spent when it
  was;
- the optional `socialLinks` slot (8 cases, skipped with their reason when the
  stores lack it): a link round-trips verbatim, `Abc` and `abc` are two accounts,
  a pair is linked once (the second user is answered the holder's record and
  nothing is written; of twenty concurrent inserts, one is stored and all are
  answered it), a link is deleted only by its owner, and a user's links go
  together and are counted;
- the optional `passkeys` slot (12 cases, skipped with their reason when the
  stores lack it): a passkey and its public key round-trip byte for byte, a
  credential is registered once (of twenty concurrent inserts, one is stored and
  all are answered it), a use is recorded only if the counter is still
  `ifCounter` (of twenty concurrent uses, one passes), rename and delete are
  owner-only, and a user's passkeys go together and are counted;
- a social flow's token, kept apart from a verification;
- **outages**, one case for each of the thirty methods whose honest answer can
  be "nothing".

**An optional method a store lacks skips its cases, with the reason** — a
store without `sessions.deleteExpiredSessions`, `tokens.deleteExpiredTokens`,
`users.findUsers`, the whole `socialLinks` slot or the whole `passkeys` slot passes the suite. A case's `needs` names what it cannot run without, one `CaseNeed` or a list
(`outage.findUsers` needs `['faults', 'findUsers']`).

The suite imports no test framework and no assertion library. It runs under
`bun test`, vitest and jest. Its cases are also exported as data
(`allCases`, or by store: `userStoreCases`, `sessionStoreCases`,
`tokenStoreCases`, `socialLinkStoreCases`, `passkeyStoreCases`, `outageCases`), with `runCase` to run one without any
runner. `skip: { [caseId]: reason }` skips a case and reports why;
`SKIP_REASONS` holds the reasons the suite gives itself.

**`faults` is optional, and its absence is reported, never passed over.**
Without it, the outage cases are skipped under the reason *"faults not
provided: the outage invariant is not proven for this adapter"*. Make your database fail the way it
really fails — for MongoDB, the `failCommand` failpoint with code 91. A wrapper
that throws in front of your adapter proves the wrapper, not the adapter.
Fail **only the method named**: `outage.write` reads the store back afterwards,
to prove the rejected write changed nothing.

`referenceHarness()` runs the suite against the reference store, and is the
example to copy.

A relation store has its own suite, `describeRelationStores({ name, harness })`
— 16 cases: round-trip, a subject whose `relation` is `undefined` read as its
entity, ids of edge characters kept exactly, absence, idempotent writes, a
tuple stored once, one write's removals and additions applied together, the
one-hop reads, the reverse index in pages, `deleteEntity`, and an outage for
each of the six methods — a write that rejects must have changed nothing.
`referenceRelationHarness()` is its example; `allRelationCases`,
`relationStoreCases`, `relationOutageCases` and `runRelationCase` are the
runner-less layer.

The API key store, `ApiKeyStore`, is a **separate, optional port**: no adapter
has to implement it, and `JanusStores` does not change. Its suite is
`describeApiKeyStores({ name, harness })` (`referenceApiKeyHarness()` is the
example; `assertApiKeyStore` and `createMemoryApiKeys()` are its guard and
reference store). Three capabilities are optional:
`bound` (`listBoundApiKeys`, `revokeBoundApiKeys`; a store with it also keeps
`scopes` and `bound` on the record), `userBound` (`listUserBoundApiKeys`, one
method that needs `bound`: `list(user, { bound })` in one read, else the core
reads the user's keys and filters) and `expiryNotice` (`listExpiringApiKeys`,
`markApiKeyExpiryNotified`), typed `ApiKeyBoundMethods`,
`ApiKeyUserBoundMethods` and `ApiKeyExpiryNoticeMethods` over `ApiKeyStoreBase`:
an adapter with one writes `implements ApiKeyStore, ApiKeyBoundMethods`. Half a pair is refused; the suite skips the cases
of a capability the store lacks, with its reason. The flows that use it are in
the [API keys guide](./docs/guide/api-keys.md).

The invitation store, `InvitationStore`, is a separate, optional port in the
same way. Its suite is `describeInvitationStores({ name, harness })`
(`referenceInvitationHarness()` is the example; `assertInvitationStore` and
`createMemoryInvitations()` are its guard and reference store). The flows that
use it are in the [invitations guide](./docs/guide/invitations.md). A store may
implement the optional `findPendingInvitation(scope, email)`; without it the
core pages through the scope's pending invitations.

### Merging two accounts — `copyCredentials`

An operator script copies one user's credentials onto a user of another
instance. It validates everything, then writes; it never overwrites a password
or a second factor the target holds; recovery codes cannot be copied, so the
report says `recoveryCodesReset` and the user mints new ones. **Both users must
have proved their e-mail and phone number**, else a `CopyCredentialsRefusal`
(`source-unproved`, `target-unproved`).

```ts
import { copyCredentials } from '@softistx/janus';

declare const oldAuth: object;
declare const newAuth: object;
declare const oldUser: { id: string };
declare const newUser: { id: string };

const report = await copyCredentials({
	from: { auth: oldAuth, user: oldUser },
	to: { auth: newAuth, user: newUser },
	take: { password: true, secondFactor: true, passkeys: true, socialLinks: true },
});
// { password: 'copied', secondFactor: 'copied', recoveryCodesReset: true,
//   passkeys: { copied: 1, skipped: 0, held: 0, conflicts: 0 },
//   socialLinks: { copied: 1, skipped: 0 } }
```

The writes are not one transaction: a refusal has `afterWrite: true` only when
something this run wrote is still stored (anything withdrawn does not count),
`copiedBeforeFailure(error)` reports what stayed after any other failure, and
running the call again finishes the rest. See [the
guide](docs/guide/account-merge.md) and its
[troubleshooting](docs/troubleshooting.md#copying-credentials-copycredentials).
A run that copied something emits `user.credentialsCopied` (with `partial: true` when it stopped part-way).

### Passkeys as a second factor, or the first

A passkey (a WebAuthn credential) is a second factor **beside TOTP, never
instead of it**: only a user whose TOTP is active may register one — unless
you opt in to `firstFactor: true` (below). The core
makes the challenge and keeps the rules; a `PasskeyVerifier` — `simpleWebAuthnVerifier()`
from `@softistx/janus-passkeys`, or your own — does the WebAuthn. Needs
a store with the `passkeys` slot, and `secondFactor` unless `firstFactor: true`;
a type refuses the configuration without them. A user who holds one can answer a sign-in's
second factor with it (`secondFactor.confirmPasskey`) and confirm a step-up
with it (`stepUp.request(user, { via: 'passkey' })`)
([guide](docs/guide/passkeys.md)). With `firstFactor: true` a passkey-only user (no active TOTP) steps up too, with user verification required (an assertion without it is `CODE_INVALID`); without it a user with no active TOTP is `SECOND_FACTOR_NOT_ENROLLED`. The step-up API is typed only when `secondFactor` is configured, whose keys derive the challenge.

```ts
import { simpleWebAuthnVerifier } from '@softistx/janus-passkeys';

const auth = janus({
	user, password: { login: 'email' }, store, hasher,
	secondFactor: { issuer: 'Clinic', keys },
	passkeys: {
		rpId: 'example.com',                       // a host: no scheme, port or path
		rpName: 'Clinic',                          // what the browser shows
		origins: ['https://app.example.com'],      // https (http://localhost, http://*.localhost or http://127.0.0.1 in dev), on rpId
		// relatedOrigins: ['https://portal.customer.org']  origins on another host (https, no path); serve /.well-known/webauthn on the rpId host
		// legacyRpIds: [{ rpId: 'a.example.com', origins: ['https://a.example.com'] }]  passkeys imported from another instance, kept under their own rpId: first-factor sign-in only (see the passkeys guide)
		verifier: simpleWebAuthnVerifier(),
		// userVerification: 'preferred' | 'required' | 'discouraged'   ('preferred')
		// freshWithin: '10m'                      how recent the session must be to register or remove
		// maxPerUser: 10                          passkeys one user may hold
		// firstFactor: false                      true: a passkey alone signs in, see below
	},
	// tokens: { passkeyRegistration: '5m' }       how long the challenge waits
	events,                                        // user.passkeyAdded, user.passkeyRemoved, user.passkeyCloneSuspected
});

const { options, challenge } = await auth.passkeys.registrationOptions(user); // options → navigator.credentials.create({ publicKey })
// `response` is what navigator.credentials.create() resolved to, as JSON (PublicKeyCredential.toJSON()), sent by the page
const passkey = await auth.passkeys.register(current, { challenge, response, name: 'Laptop' }); // fresh session
await auth.passkeys.list(user);                          // Passkey[], oldest first — no public key, no counter
await auth.passkeys.rename(user, passkey.credentialId, 'Work laptop'); // true | false
await auth.passkeys.remove(current, passkey.credentialId);            // true | false; fresh session

// Sign-in: `signIn` answers a challenge that says what can answer it.
const result = await auth.signIn({ email, password });
if (result.status === 'secondFactor') {
	result.methods;                  // ['totp'] or ['totp', 'passkey']
	result.passkeyOptions;           // → navigator.credentials.get({ publicKey }); only with 'passkey'
	// `assertion` is what navigator.credentials.get() resolved to, as JSON, sent by the page
	const signedIn = await auth.secondFactor.confirmPasskey(result.challenge, assertion, { device });
	// Holding only the challenge later? Re-read the options: counts no attempt, spends nothing
	// (needs TokenStore.findToken; see docs/guide/passkeys.md)
	const options = await auth.secondFactor.passkeyOptions(result.challenge);
}

// Step-up: nothing is sent, the options come back.
const issued = await auth.stepUp.request(user, { via: 'passkey' }); // { via: 'passkey', challenge, options, expiresAt, user }
const session = await auth.stepUp.confirmPasskey(request, issued.challenge, assertion); // stamps the session
```

**Passkey as the first factor (passwordless sign-in).** With
`passkeys: { …, firstFactor: true }` (default `false`; `secondFactor` is optional
with it, needed only for a TOTP) a user needs no TOTP to register a passkey, which is then asked
discoverable with user verification required, and signs in with it alone:

```ts
// 1. Anonymous: nothing says who the visitor is.
const { options, challenge, expiresAt } = await auth.passkeys.signInOptions();
// options -> navigator.credentials.get({ publicKey }); keep `challenge` with the visitor.

// 2. What the browser answered; the same result as a password sign-in.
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

`secondFactor.confirm` and `secondFactor.recover` take the same `guard` option
(`SecondFactorSignInOptions`): it runs once the code (or recovery code) matched and
before it is spent, the factor written or any session or device token opened,
so a refusal leaves the challenge unspent and nothing to revoke (see [the guide](docs/guide/second-factor.md#refusing-a-sign-in-by-policy)):

```ts
await auth.secondFactor.confirm(challenge, code, {
	guard: (user) => {
		if (isDisabledUpstream(user)) throw new Error('Account disabled'); // your own check
	},
});
```

A refused assertion is `CREDENTIALS_INVALID` with `reason: 'passkey'` (for
your logs, never a body); a bad, spent or lapsed challenge is a `TOKEN_*` error; no TOTP is asked.
`signInOptions` is anonymous and stores a token per call: rate-limit it. A type
with an e-mail registers a passkey, beside a TOTP or as a first factor, only once
the e-mail is verified (`EMAIL_UNVERIFIED`), so an address squatter holds none; the assertion must
carry its user handle; and the two flows are on the type only with a literal
`firstFactor: true`, which also types the whole `auth.passkeys` surface for a
type with no password login. See the [guide](docs/guide/passkeys.md#passkey-as-the-first-factor).

The types are `PasskeySignInApi` (the `secondFactor.confirmPasskey` and `secondFactor.passkeyOptions` addition),
`StepUpPasskeyApi` (the `stepUp.request(…, { via: 'passkey' })` and
`stepUp.confirmPasskey` addition), `StepUpByPasskey` (what that request
answers) and `SecondFactorMethod` (`'totp' | 'passkey'`, the items of
`methods`); all exist only with the `passkeys` block.

The WebAuthn challenge is **an HMAC of the sign-in's (or step-up's) token
secret**, derived per purpose from the sealing keys: nothing else is stored.
`confirmPasskey` takes the same five attempts per challenge as `confirm` and
`recover` — an assertion that does not verify, or names a credential that is
not the user's, is `CODE_INVALID` with `attemptsLeft`, the fifth spends the
challenge — and opens the session, with the same new-device handling. A counter
of `0` (stored or received) is always accepted; a counter that did not move
forward (both non-zero) is refused the same way **and** emits
`user.passkeyCloneSuspected` — the passkey stays active. On success the
passkey's `counter`, `backedUp` and `lastUsedAt` are updated.

`PASSKEY_INVALID` (400) is a response that does not verify (`reason` says why:
`challenge`, `origin`, `rpId`, `signature`, …) or a name that is not 1 to 100
characters (`field: 'name'`); `PASSKEY_TAKEN` (409) a credential already
registered; `PASSKEY_LIMIT` (409) a user at `maxPerUser`. A user without an active TOTP gets `SECOND_FACTOR_NOT_ENROLLED` (unless `firstFactor` is on); a
stale session `STEP_UP_REQUIRED`; the challenge `TOKEN_UNKNOWN`, `TOKEN_SPENT`
or `TOKEN_EXPIRED`.

## Traps

**`createServiceAsSystem` is refused until you opt in, and janus cannot tell who called it.** With no `apiKeys.service.authorizeSystem` hook it throws `API_KEY_REFUSED` (no `userId`); the member `authorize` hook is never called for it. The `actor` is a label for your own logs, not a proof: expose the method to trusted server code only (a CLI, a job), never behind a request, and let the hook allow the actors you know.

**A service key takes a `lifetime` or an `expiresAt`, never both.** Both is `API_KEY_INVALID` (`field: 'expiresAt'`) and nothing is written; neither on `createService` is `field: 'lifetime'`. On `rotateOwned`, neither keeps the old key's expiry (a never-expiring key needs `'never'` in `lifetimes`).

**A provider resolved at request time is looked up on every `start` and `complete`.**
`social.resolveProvider(name)` is called each time, so keep it cheap (read one record,
cache what is slow); a throw (a `StoreFailure`) reaches the caller
as it is, never as an unknown provider, and at the callback it forces the user to
restart, since the flow is spent before the lookup. A name another user type
configures statically never reaches it. Answer the provider for
exactly the name asked: one provider for every name merges accounts across
connections. Never reuse a name for another identity
provider while links to it exist: the link is keyed by the name, so the new
provider's accounts would meet the old one's links.

**`background()` waits only for its own tasks, and a task outlives the request.**
`settled()` waits for the tasks of the runner it is called on, so build one
runner per process (or per test) and share it. A task runs after the response:
it must not read anything tied to the request (a body stream, a transaction, a
scoped connection), or it fails and logs `<name> failed in the background: …`.
Copy what it needs before calling `run`.

**`verifyToken` answers `null` for every bad token.** A renamed `purpose`, a key dropped while tokens it signed are still out, an expired or a changed token all look the same, by design: answer 404 or 410, never say which. Keep a key until its tokens have expired ([guide](docs/guide/signed-tokens.md)).

**`sealerFor` answers a silent `null` when a value cannot open.** Renaming a
`purpose`, or dropping a key before every value sealed with it was sealed
again, makes `unseal` answer `null` for those values, as it does for any
failure. The only trace is a `JANUS_SEALER_UNKNOWN_KEY` warning, once per
unknown key id, naming the id and never a value. Keep a purpose for good, keep
a key until `needsReseal` is `false` everywhere, and treat a `null` for a
stored value as an incident, not as "no value". Build the sealer once, at
start: the warning cap is per sealer.

**Janus never enforces an API key's scopes or bound object.** `create` stores
`scopes` and `bound` and `authenticate` answers them on the key principal
(`principal.scopes`, `principal.bound`), but no call refuses a request for
them: a key scoped to `tools:read` authenticates on every route like any
other. Check them in your own handler, and treat `null` as you decide (a key
created without scopes is not a key with every scope unless you say so).

**`magicLink.enabled` only guards the core calls.** With `magicLink: { enabled:
false }` the three calls refuse with `MAGIC_LINK_DISABLED`, and a link already
e-mailed before the switch works again if the switch goes back on within its
TTL (`confirm` refuses before it reads the token, so it is not spent). Your own page must still read
`auth.magicLink.enabled` to hide the button; the adapters mount no magic-link
route and map the error to 404 by the code's status.

**Invitation types: list the former type first, and never reorder while legacy
invitations are pending.** An invitation stored without a `type` reads as the
first type listed in `invitations.type`. Putting a passwordless type first would
make the pending password invitations of before acceptable with the code alone,
with no password chosen.

**`@softistx/janus-mongo`: run `syncMongoInvitations(db)` before deploying the
release that adds `type`** (and `revokedBy`/`resentBy`): the collection's strict
validator refuses the new fields until it runs. `@softistx/janus-drizzle` needs
its migration first, too.

**The `type` of `invitations.issue` is checked at compile time** against the
names `invitations.type` lists (required with several, optional with one); a
value that comes from a request is still refused at run time as
`INVITATION_INVALID` (`field: 'type'`).

**A custom `SessionStore` on the old signature ends every session once
`issuedBefore` is passed.** `revokeUserSessions(userId, at, except?)` still
compiles, but a store that ignores the fourth argument revokes every session
of the user, the ones opened after the cut-off included. Honour
`createdAt < issuedBefore`, run `describeJanusStores` (the
`sessions.revokeUserIssuedBefore` case fails on it), and upgrade the adapters
together with the core.

**A custom `TokenStore` must honour `userId` in `consumeToken`.**
`consumeToken(tokenHash, kind, at, userId?)` is one conditional write: with
`userId`, a token of another user is answered `null` and left unspent. janus
fails closed when a store answers another user's token (`TOKEN_UNKNOWN` and a
`JANUS_TOKEN_STORE_IGNORES_USER_ID` warning, once per store), but that store
has already spent the token, so the owner's link is lost. Put `userId` in the
condition beside the hash and the kind, run `describeJanusStores` (the
`tokens.consumeBound` case fails on it), and upgrade the adapters together
with the core.

**A sign-up with `signUp.prepare` can squat somebody's address.**
Anybody can register an address they do not own and choose its password. If
the real owner then confirms the verification mail that went to it, the
address is verified and the squatter's password stays on the account
(account pre-hijacking). Two habits close it: the `taken` notice carries a
`resetPassword` link — a reset proves the address and replaces the password —
and every verification mail says to ignore it if the visitor did not ask for
it. Keep the password: `firstProof: true` would drop every honest signer's
password too, so it fits only an application whose users set the password
after proving the address (or that signs in by link or code).
`signUp.prepare` exists only on a type
whose login is its e-mail field: with a username as the login, a taken
username would reveal an account and mail a stranger.

The third habit is to **confirm only behind a session, always passing
`session.user`**: `verifyEmail.confirm(token, { user: session.user })` and
`changeEmail.confirm(token, { user: session.user })`
(a `User` or an id, as `send` takes; on each type and at the root). A link
issued to another user is `TOKEN_UNKNOWN` — the same error and message as an
unknown token — **it is not spent and nothing is written**, so the real
owner's own link, opened signed in as themselves, still works. The check is
part of the store's atomic spend, so a race cannot spend a mismatched token.
A `user` key that holds nothing (`{ user: session?.user }` with no session)
binds to nobody and is refused, never confirmed unbound. **An anonymous
confirmation stays open to whoever holds the link**: its defences are
`firstProof: true` and the reset link above.

**Upgrading: `avatar` is reserved, and a stored `fields.avatar` stops being read.**
A schema field or a user type called `avatar` is refused, and the
`fields.avatar` rows already hold is no longer read: `user.avatar` is janus's
own answer. Rename the field, move the stored values, and deploy the adapter's
migration or sync (`syncMongoStores(db)`, the drizzle migration) before the
new janus, or with it. The move overwrites a target key a row already holds, so
pick a name no row uses, or check first. The snippets are in
[troubleshooting](docs/troubleshooting.md#avatar-is-a-field-janus-sets-itself-rename-it).

**An avatar needs a fresh id for every upload, and its image stored first.**
`avatar.set` records the id; it stores nothing. Write the bytes to your storage
under a new id (`crypto.randomUUID()`), then call `set`: if the call fails the
image is an orphan nobody points at, never a record pointing at missing bytes.
Reusing the id of the current image lets a storage `replace` overwrite the
image the user is showing, and the later removal of the former image — the
same id — delete the new one. The former id is in `user.avatarChanged` and
`user.avatarRemoved` as `formerAvatarId`; `@softistx/janus-webhooks` does not carry
it, so delete the image from the `janus({ events })` listener.

**`avatar.set` and `avatar.remove` check nothing about who asks.** They are
server-side methods, like `update`: no session, no step-up, no ownership. Who
may change a user's avatar, and who may see one, is the application's to
decide before it calls them — janus holds an id, not an access rule.

**A type's own `confirm` spends another type's token; the root's does not
need the type.** With several user types, `auth.admin.verifyEmail.confirm`,
`resetPassword.confirm` and `changeEmail.confirm` answer `TOKEN_UNKNOWN` for a
token issued to a member, and the token is spent — the right type then answers
`TOKEN_SPENT`. A page that does not know the type calls the root's `confirm`
([Confirming a link at the root](#confirming-a-link-at-the-root-of-several-types)).

**The root `resetPassword.confirm` applies the strictest `minLength` of the
types with a password** — a password type with no e-mail counts too, since the
root cannot tell: it can never be reset, but its rule still applies at the
root. It checks the password before the token is spent, so a refused password
never costs the link; a type with a shorter rule sees the stricter one at the
root only, and `PASSWORD_TOO_SHORT` reports that `minLength` and the `userType`
that set it. The type's own `confirm` applies its own.

**Once `secondFactor` is configured, switch on `signIn`'s `status`** — and
on `signInCode.confirm`'s, `magicLink.confirm`'s and `signInProven`'s. A user whose factor is active gets
`{ status: 'secondFactor', challenge, expiresAt, userId }`, with no `token`
and no `session`: an e-mailed code or link proves the e-mail, not the factor.
`userId` is for your logs and rate limits — answer the visitor the
challenge alone.
`if (result.status === 'secondFactor') …` before anything reads them.

**A challenge is a secret, like a session token** — `signIn`'s and
`signInCode.request`'s alike. Keep it in a short-lived `HttpOnly` cookie or
the body of the code form — never in the e-mail, never in a URL, where logs,
proxies and the `Referer` header see it, and never in a log. The e-mail holds
the code and nothing else.

**Confirm a step-up on the request that asked for it.** `stepUp.confirm`
stamps the session the request presents, and only a standing session of
the challenge's user: a challenge carried to another browser, or confirmed
after a sign-out, is `TOKEN_UNKNOWN`. Its challenge is a secret like
`signInCode`'s — and check freshness on the server with `assertFresh`, never
from a flag the client keeps.

**`stepUp.request` is throttled per user, only when it e-mails.** An
e-mailed code gets five guesses per challenge and a new challenge takes only
a new `request`, so a stolen session could keep asking and fill the user's
inbox: the mail throttle refuses the sixth in a window with `MAIL_THROTTLED`; the code
last sent still works.
A step-up confirmed with the app (`via: 'secondFactor'`) sends nothing and is
not counted.

**Answer `signInCode.request` the same whether it issued a code or not** —
the same status, body and cookie: set a random challenge when it answered
`null`. The code route then still tells a decoy (`TOKEN_UNKNOWN`) from a
real challenge (`CODE_INVALID`, `attemptsLeft`, or `TOKEN_SPENT` once a later
request spent it): answer its refusals alike
where addresses must stay secret. The request is throttled **per
address**, counted before anything is looked up, so an unknown address is
refused past the limit as a registered one is. By default at most one code is
live per user — a new `request` spends the one before — so the throttle bounds
how often anyone who knows an address can fill its inbox or cancel its owner's
code; it does not stop it. `signInCode: { live: 'all' }` cancels none: every
code works until it lapses or one signs the user in, each with its own five
attempts, and the throttle then bounds how many are live ([keeping every code
live](docs/guide/sign-in-code.md#keeping-every-code-live)).

**`signInProven` trusts the id you give it — give it only one your server
proved.** It checks no credential: an id read off a request body, a query
string or a cookie the client wrote signs in whoever sent it, as that user.
The same holds for the `amr` and `authenticatedAt` you pass: an `amr` with `mfa` skips an active second factor, and `sessions.reauthenticate` raises a session on your word alone. Call it right after verifying a proof you issued — an invitation token
(single use, expiring, stored hashed), a channel of your own — and take the
id from that proof's record. For an invitation, it replaces
`magicLink.request` + `confirm`, which counts against the mail throttle:
five anonymous requests for the invitee's address would make the
acceptance answer 429.

**Call `verifyEmail.proveFirst` first: it drops the password and revokes
every session.** On an e-mail never proved, it does what a first sign-in by
link does, so a password set before it is erased — the invitee's own,
chosen on your acceptance form, included — and a session opened before it
is revoked. Accept an invitation in this order: `findOrCreate` (find or
create in one call; `findByEmail` then `create` does the same in two), then
`verifyEmail.proveFirst`, then `setPassword` on a type with
a password, then `signInProven`. Called after `setPassword`, the person
signs in once and then finds `signIn` answering `CREDENTIALS_INVALID`
(`reason: 'noPassword'`). **It is privileged, like `signInProven`**: it
checks no credential, so call it only right after your server verified
its own proof of the inbox — an invitation token it mailed to that
address — on the user that proof names, whose e-mail is the address the
proof reached; never with an id a request supplied, or anybody can wipe
anybody's password, second factor and avatar and sign them out.

**`findByEmail` and `findOrCreate` are account-existence oracles — never
expose either to an anonymous client.** `findByEmail` answers whether
somebody of the type holds an address, at once, with no throttle;
`findOrCreate` is worse, since it also creates accounts: an address nobody
holds becomes one. Call `findOrCreate` on the server only, after your own
proof, with the key read from that proof's record. A route that calls
`findByEmail` on an address a visitor typed tells anybody who has an account.
Call `findByEmail` on the server, after
a proof of your own — an invitation token your server issued and just
verified — with the address read from that proof's record, never from the
request. A visitor who types an address goes through `magicLink.request` or
`signInCode.request` instead: throttled per address, and answered with the
same page whether they issued or not.

**Confirm a sign-in link from a `POST`, never from its `GET`.** Mail
scanners open every link in an e-mail before the user does: a route that
calls `magicLink.confirm` on the link's `GET` spends it for the scanner, and
the user's click answers `TOKEN_SPENT`. Link to a page that spends nothing,
whose button posts the token — and echo into that page only a token of the
token's shape. Refuse that `POST` from another site — check its `Origin`,
or `Sec-Fetch-Site: same-origin` — or any page can sign a visitor into an
account whose link it holds. Send that page with
`Referrer-Policy: strict-origin`, not `no-referrer`, which makes its form's
`Origin` `null` and the check refuse its own button. Whoever opens the link signs in, on the device
that opened it: where the sign-in must complete in the browser that asked,
send a code.

**The first sign-in by link or code drops the password and the second
factor.** `signUp` does not wait for the address to be proved, so anyone can
register somebody else's e-mail with a password of theirs. When `signInCode.confirm` or `magicLink.confirm`
proves an e-mail never verified, it drops the password, the avatar and the second factor
— active or waiting, with its recovery codes — and signs out every session
before opening its own — so a user who signed
up, never verified, and then signs in by code has no password afterwards,
and `signIn` answers `CREDENTIALS_INVALID` (`reason: 'noPassword'`). Offer
`setPassword` after such a sign-in, or send `verifyEmail` at sign-up. An
e-mail changed by `update` is unverified again, and its first proof by link
or code drops both too. **A factor cannot be enrolled before that
proof any more**: `secondFactor.enroll`, `secondFactor.activate` and the passkey
registration refuse a user whose e-mail is never verified with
`EMAIL_UNVERIFIED`, so send `verifyEmail` before offering them (a type with no
e-mail is not asked). **`update` cannot move the e-mail of a user who holds a
factor or a passkey** (`EMAIL_CHANGE_NEEDS_PROOF`, nothing written): use
`changeEmail`, which proves the new address. Only a factor stored before these
rules is still dropped. An e-mail already verified keeps both — and
`changeEmail.confirm` verifies the new address itself, so the first proof
afterwards drops nothing.

**Gate `changeEmail.send`, and tell the former address.** Whoever changes the
e-mail takes over every password reset and sign-in link: call `send` behind
`assertFresh` or a step-up, never on a session alone, and mail the address the
user had from `user.emailChanged` (`formerEmail`) — once the change landed it
is kept nowhere else.

**Run the adapter's migration before using `changeEmail`.** The tokens store
must list the `changeEmail` kind (janus-drizzle 0.8's migration, janus-mongo
0.9's `syncMongoAdapter`); until then every `send` is `STORE_FAILED`.

**Run the adapter's migration before the version that writes `socialFlow`
tokens or uses the `socialLinks` slot.** The tokens store must list the
`socialFlow` kind and the links table or collection must exist (janus-drizzle
0.14's migration, janus-mongo 0.15's `syncMongoAdapter`); until then the first
write of a `socialFlow` token is `STORE_FAILED`. janus-drizzle wires the slot
only when you pass it the `socialLinks` table, so an application that does not
use social sign-in applies nothing.

**Every `janus()` that signs users in needs the same `secondFactor`.** An
instance without keys never signs in a user whose factor is active: `signIn`
throws a `TypeError` rather than open a session on the password alone. Build
the configuration once and import it everywhere.

**Never remove a sealing key while a secret is sealed or a recovery code
hashed with it, nor change a key under the same id.** That user's next
sign-in is a `TypeError`, not a refusal — or, for a key changed, recovery
codes that silently match nothing. For a recovery code, only
`secondFactor.recover` throws; `regenerateRecoveryCodes` still works while
the key sealing the secret is held, and is the way out: it hashes the new
codes with the first key. Put the new key first and keep the old one
until your database holds no secret and no recovery code starting
`v1.<old id>.`: recovery codes are never hashed again, so a user who does not
regenerate them keeps the old key in use.

**`activate` answers `{ user, recoveryCodes }`, not the user** (since 0.10).
`(await activate(user, code)).hasSecondFactor` no longer compiles; read
`.user`. The codes are shown **once** — no call answers them again — so show
them on that response, sent with `Cache-Control: no-store`, and never log them.

**`enroll`, `disable` and `regenerateRecoveryCodes` do not know who is
calling.** Whether the user proves their password or a code first is yours
to decide; without a check, a stolen session can switch the factor off.
`regenerateRecoveryCodes` asks for the app's code, and nothing else.

**Past five wrong codes, `regenerateRecoveryCodes` refuses the right one
too**. The attempts are counted per user, in the store, in
15-minute windows: the sixth call in a window is `CODE_INVALID` with
`attemptsLeft: 0`, `reason: 'throttled'` and `retryAfter` (seconds until the
window frees), and the message *too many codes tried*, whatever code it
carries, and nothing is written. `stepUp.confirm` with an app's code shares
the count and refuses the same way. Tell the user to wait `retryAfter`
seconds — a new challenge does not help; a challenge whose own five tries are
spent carries no `reason`: request a new one; a code accepted —
a regenerate, or a sign-in finished with the app — starts the count again.
A thief with the session can therefore spend a user's five attempts and
hold them off for a window: that is the price of bounding the guesses.

**Two sign-ins with the same recovery code at once open one session.** The
other rejects with `VERSION_CONFLICT`, not `CODE_INVALID`: answer it as "sign
in again". Two *different* codes typed on one challenge at once are another
matter: the later one can still be removed from the user before it finds the
challenge spent, so two codes go for the one session the challenge opens.

**A sign-in given no `device` tracks nothing.** Absent, `newDevice` is
`false`, `deviceToken` is `null` and no event is sent — not "a new device".
Pass `{ device: null }` for a client that holds no token yet, or it is never
given one.

**`undefined` is not `null`.** A cookie read as `string | undefined` and
passed as `device` is untracked whenever the cookie is missing — a compile
error under `exactOptionalPropertyTypes`, silent without it. Write
`{ device: cookie ?? null }`.

**Give the device again to `secondFactor.confirm` and `recover`.** The
challenge `signIn`, `signInCode.confirm` or `magicLink.confirm` answers
carries no device, so a confirmation called without `{ device }` is
untracked, whatever the sign-in was given:
`auth.secondFactor.confirm(challenge, code, { device: cookie ?? null })`.

**Every `janus()` that signs users in needs the same `devices`.** An instance
without `devices` throws a `TypeError` for any `device`, and one whose keys
differ reports every other instance's devices as new.

**One device cookie holds one user's token.** Two people sharing a browser
who take turns signing in each present the other's token, which proves
nothing for them: each gets a new token, and a notice, at every turn.

**Removing a device key forgets every device it signed.** Each is reported
new once, at its next sign-in. It is the only way to forget devices — there
is no per-device forget — so rotate by putting a new key first and keeping
the old one.

**A device token is not a credential.** It proves only that this user signed
in on this device before. Never authenticate a request with it, and never
let it skip a password or a second factor.

**A `SignedIn` built by hand needs `newDevice` and `deviceToken`** (since
0.17): a test double that answers `{ status, user, session, token }` no
longer compiles — add `newDevice: false, deviceToken: null`.

**On a user type, only `setOf` makes a set.** A user passed as it is — or
`{ type: 'staff', id, relation: 'managers' }` written out — is that one user,
even with a field named `relation`. The compiler refuses the written-out set
in `grant()` and `revoke()` where the relation admits one. From JavaScript it grants that user, silently,
where the relation also admits the user — and is refused where it does not.
`grant(note, 'readers', setOf(bob, 'managers'))`. A spread of a set is still
the set; **through `JSON` or `structuredClone` it comes back as the user** —
call `setOf` again, or `parseSubject` on its notation (`staff:u1#managers`).

**Narrowing a model hides stored tuples; it does not delete them.** A tuple
the model no longer admits grants nothing, and `revoke()` refuses it — remove
it with `relations.write({ remove: [tuple] })`, or widening the model again
brings it back.

**The first session credential present wins, not the first valid one.**
`Authorization: Bearer`, then `X-Session-Token`, then the cookie. A client that
sends a lapsed bearer beside a live cookie is anonymous, and it should fix its
header rather than be rescued in silence.

**An outage is not anonymous.** `authenticate` rejects with `STORE_FAILED` when
the store cannot answer. Answer 503: a 401 would sign everybody out during an
outage, and send them to a sign-in page that cannot work either.

**Never put a `CREDENTIALS_INVALID`'s `reason` in a response body.**
`unknownLogin` is an account-enumeration oracle. `signIn` compares against a
dummy hash when nobody holds the login. After a refusal (a wrong password, or an
inactive or unverified account once it matched) against a hash
cheaper than the current cost (another hasher's, or older parameters where
`needsRehash` is true) it waits instead of running a second compare, up to the
estimated time of one current-cost verify, so the hashing time does not tell.
A hash costlier than the current cost still answers slower: a known limit.
**The store's own latency still does**, and that limit is stated rather than
denied. `resetPassword.request` answers `null` for an unknown e-mail for the
same reason: answer the visitor the same page either way.

**`request` sent off the visitor's request swallows `MAIL_THROTTLED`.** A
`request` for an address with an account looks it up and writes tokens; one
for an address nobody holds stops at the lookup — so an application that
must not tell the two apart by time runs `request` in the background, where
its refusal reaches nobody. Call `prepare(email)` in the visitor's request
instead — counted, nobody looked up, the same time for any address — and
answer its `MAIL_THROTTLED`; run `send()` in the background. **Never await
`send()` in the visitor's request**: its time is `request`'s. And it runs
once — a second `send()`, or one after a failed one, is a `TypeError`:
`prepare` again.

**`resetPassword.inspect(token)` reads a link without spending it, and
`confirm(token, password, { beforeConfirm })` (`ResetPasswordConfirmOptions`)
can refuse before anything is written.** `inspect` answers the user's id (at the root `{ id, type }`), or
`null` for an unknown, spent, lapsed or stale link, alike, so it does not tell
which users exist. `beforeConfirm(user)` runs before the link is spent, the
password set or a session ended: what it throws is rethrown, and the link
stays valid. Both read through the store's optional `findToken`
(`UNSUPPORTED` without it). See [looking at a link without spending
it](docs/guide/email-flows.md#looking-at-a-link-without-spending-it--inspect-and-beforeconfirm).

**`resetPassword.confirm` signs the user out everywhere, and opens no session.**
Whoever had the old password loses their sessions, and a sign-in they left
waiting on its second factor is spent with them — as it is by `setPassword`
and `changePassword`; what the visitor does next is
your policy. A password refused for its length does not spend the token.

**Only the last reset link works, and only until the password changes.** A
`resetPassword.request` spends the user's earlier links, and any password
written — by a link, `changePassword` or `setPassword` — spends every link
still live, so an older e-mail's link answers `TOKEN_SPENT`. Tell the visitor
to use the latest e-mail. Each request cancels the link before it, so the
mail throttle bounds `resetPassword.request` per address, five per 10
minutes.

**`signIn` throttles each login, not each client.** Ten passwords per login
per 15 minutes, then `CREDENTIALS_INVALID` with `retryAfter` until the window
ends — the right password too, so tell the visitor to wait `retryAfter`
seconds rather than that the password is wrong. `CredentialRefusal` gained
`'throttled'`: an exhaustive `switch` over `error.reason` must handle it.
`changePassword` counts in the same budget, so wrong current passwords can
make `signIn` answer throttled, and the other way round. A
test that tries more than ten wrong passwords at one login over a
`fixedClock` is throttled too: advance the clock past `retryAfter`, or wire
`signIn: { throttle: false }`. **Somebody who knows a login can keep its
password sign-in shut**, ten tries a window; a sign-in code or link, when you wire them, still opens it — the throttle counts passwords, never those.
On a store with no TTL (PostgreSQL through `@softistx/janus-drizzle`), schedule
`collectExpired()`: every login tried adds a row per window, and it deletes them. One password tried against
many logins is not counted: rate-limit `signIn` per client address yourself
([passwords](docs/guide/passwords.md#what-you-still-limit-yourself)). The
counts live in the tokens store: a flushed or evicting Redis forgets them,
and a tokens store that cannot answer fails every password sign-in with
`STORE_FAILED`.

**The mail throttle counts each flow on its own, and it is not a per-client
limit.** Five requests per window for one address (`magicLink.request`,
`signInCode.request`, `resetPassword.request`) or one user
(`verifyEmail.send`, `changeEmail.send`, and `stepUp.request` when it e-mails), then
`MailThrottledError`: answer 429 with `Retry-After: retryAfter`. It is safe to
show the visitor — it reveals nothing about accounts, unlike `reason`. A refused
request is counted too, but the window is fixed and cannot be extended.
**A refused request spends, invalidates and rotates nothing**: the last link or
code sent, by anyone's request, still confirms until it expires, so somebody
who knows an address cannot shut its e-mailed sign-in or reset — at most they
fill the inbox, five e-mails per window per flow. Tell the visitor to use the
last e-mail they received, or to wait `retryAfter` seconds. The default window
(`'10m'`) is no longer than the shortest default token lifetime; if you set a
`tokens.*` lifetime shorter than `mail.throttle.window`, the last code can
expire first, so keep the window no longer than the shortest you use — `janus()` warns for
it, once per call, through `process.emitWarning` with the code
`JANUS_THROTTLE_WINDOW` ([troubleshooting](docs/troubleshooting.md#janus-tokensflow-is-5m-shorter-than-mailthrottlewindow-10m-)). `janus`
never sees IP addresses, so one client asking for many addresses is not
counted: add a per-IP ceiling with `@softistx/redis` rate limits
(`defineRateLimit`, `bindRateLimit`; `enforce()` throws `GuardError`
`RATE_LIMITED`, `retryAfter` in milliseconds —
[example](docs/guide/email-flows.md#requests-that-send-e-mail-are-throttled)). A test suite that requests more than five of
one flow for one address or user over a `fixedClock` is throttled: advance the
clock past `retryAfter`, or wire `mail: { throttle: false }`. The counts live
in the tokens store, so on a store with no TTL (PostgreSQL through `@softistx/janus-drizzle`) schedule
`collectExpired()`, which deletes them; a
flushed or evicting Redis forgets them, and a tokens store that cannot count
throws `STORE_FAILED` with nothing issued
([e-mail flows](docs/guide/email-flows.md#requests-that-send-e-mail-are-throttled)).

**`collectExpired()` also collects lapsed one-time tokens, and a custom
tokens store has to implement `deleteExpiredTokens` for it.** Without the
method, only the sessions are collected — or `UNSUPPORTED`, when the sessions
store has none either — and the throttles' counts pile up on a database with
no TTL. Once a lapsed token is collected, its link answers `TOKEN_UNKNOWN`
instead of `TOKEN_EXPIRED` or `TOKEN_SPENT`: a page that tells the two apart
should treat the third as "this link is no longer valid"
([sessions](docs/guide/sessions.md#collectexpired)).

**A sign-in can move a user's `version`.** Rewriting a stale hash is a write. A
user object read before that sign-in, and then passed as `ifVersion`, gets
`VERSION_CONFLICT`. That is the conflict doing its job: read the user again.

**Expiry is decided by the core, not by the store.** A store may still hold a
lapsed session, and `authenticate` answers it as anonymous. A TTL index keeps
storage tidy; it is not the expiry mechanism.

**`update` merges, then validates the whole.** The patch is spread over the
stored fields and the result is checked against the schema, so a patch can
never leave a user that the schema would refuse. Pass `ifVersion` to make the
write conditional on what you read. A patch that moves the e-mail of a user
holding a second factor (active or waiting) or a passkey is refused with
`EMAIL_CHANGE_NEEDS_PROOF` before any write: the new address is unproved, and
its first proof would drop them. Use `changeEmail`. A patch that moves the
e-mail spends the user's sign-in codes and links before the write
([guide](docs/guide/users.md#moving-the-e-mail-ends-what-was-e-mailed)). The passkeys are listed
just before the write, so a passkey registered in that instant can still
slip through; `passkeys.register` re-reads the user after its insert and
withdraws when the e-mail is unproved, or is not the address (or the
verification date) it checked, so none survives. That fails closed: a
`changeEmail.confirm` (or a `verifyEmail` re-proof of the same address) landing in that instant withdraws a legitimate passkey
(`EMAIL_UNVERIFIED`) and the user registers again.

**`findMany` answers fewer users than ids, never `null` in their place.** An
unknown, malformed or other type's id is left out and a repeated one answered
once, so `users[i]` is not the user of `ids[i]`: build a `Map` by `user.id`.
An outage is `STORE_FAILED`, never a shorter list — a row whose user is
missing from the answer is one nobody holds.

**Under `bun test`, pass `runner: { describe, it }`.** Measured: Bun gives a
test file `describe` and `it` as bare identifiers, not as properties of
`globalThis`. jest, and vitest with `globals: true`, are found without it.

**`undefined` is not an absence here.** Every method that can find nothing
answers `null`. `undefined` is what a missing property *and* a function with no
`return` both produce, so a store that forgot to answer would report "not found"
by accident. `null` has to be written on purpose.

**The notation is typed, and refuses Keto's untyped subject.**
`team:t1#members@staff:u1`, and `team:t1#members@team:t2#members` for a subject
set. No part may hold `@`, `#` or a parenthesis, and a type may not hold a `:`,
so every string reads one way. `parseTuple` refuses `team:t1#members@grace`,
and its message says what a subject is.

**`parseTuple` throws a bare `TypeError`, not a `JanusError`.** Nothing in this
package reads a tuple off the network, so a malformed string came from your own
code — a wiring mistake, and no handler should answer one.

**`mintedAt` is not `createdAt`.** The sequence may have borrowed a millisecond
and a clock that stepped backwards is held rather than followed, so it is
accurate to the millisecond and no further.

**`mintId(now)` steers ids forward, never back.** The last millisecond is
module state, so passing a `now` earlier than an id already minted in this
process does not produce an earlier id — it holds the last one and keeps counting,
because a decreasing id would break the pagination cursor, which is the whole
reason the core mints ids at all. A test that needs a fixed instant wants
`fixedClock`, not this argument.

**Error codes are `SCREAMING_SNAKE`, everything else is `camelCase`.** The codes
are data values, not keys. There is no `snake_case` key anywhere in this package,
unlike Ory — a Biome naming-convention rule holds it.

**`list()` costs what the subject can reach, every round.** It walks backwards
from the subject — every page of `findObjects` for every id each step reaches —
and repeats a round whenever a relation loops back on itself (a folder
viewable through its parent) until a round finds nothing new. Fine for what one
user can see; not for a subject set holding most of the database, which wants
a query of your own.

**`can()` wants the loaded object, spread.** `{ type: 'record', ...record }`: a
`fromField` reads its field there, and a field missing at run time is a
`TypeError`, never a denial. `null` in the field holds nobody.

**A `lookup` is your code, and not guarded.** A lookup that throws rejects
`list()` with its own error, as it threw. Never answer `[]` for a database that
could not answer: that is a denial made of an outage.

**A user event is sent at most once, from the process that wrote.** It is
handed to the listener after the write, in the same process: a crash between
the two loses it, and nothing sends it later. Build what must not miss one
— a billing sync, a search index — to also read the users themselves now and
then, and treat events as the fast path. A slow listener slows every flow
that sends one, since it is awaited: queue the event and return.

**The flow cookie is a secret.** `social.start` answers `setCookie`, an
`HttpOnly`, `SameSite=Lax` cookie (`Strict` would not travel on the provider's
redirect) holding the flow: keep it out of URLs and logs, and send
`auth.social.cookie.clear()` once `complete` has run, unless it refused with
`flowSpent: false` (a missing cookie or a foreign `state`: the real callback may
still come). Its name is `auth.social.cookie.name` — `__Host-janus-social-flow`
when the session cookie has no `Domain`, is `Secure` and has `Path=/`, else
`janus-social-flow`. A refusal raised after the flow was authenticated carries
`returnTo`, the path the flow was started with (not for logs); `FLOW_MISMATCH`
and `FLOW_EXPIRED` never do.

**A flow is single-use.** Once the `state` matched, every outcome (a refusal
included) spends it, and so does a cookie whose contents were changed or a
flow that lapsed: a second callback is `FLOW_EXPIRED`, so start again. A
callback with no cookie, or a foreign `state`, is `FLOW_MISMATCH` and leaves
the flow unspent. Behind a BFF, `flow` may live in the BFF's own cookie instead
of `setCookie`; it is the same secret.

**An e-mail match links only when both sides vouch.** A user the provider's
e-mail names is linked and signed in only if the provider reports
`emailVerified` **and** the local account verified its e-mail; otherwise
`EMAIL_NOT_VERIFIED_FOR_LINK`. That code and `SIGN_UP_DISABLED` tell the
visitor an account exists, as `findByEmail` does: show them with that in mind.

**A pre-squatted, unverified local account blocks the auto-link.** Somebody
who registered the address first is not displaced by a sign-in with the
provider. The real owner recovers with `resetPassword`, or `verifyEmail` with
`{ firstProof: true }`, which prove the address and drop the squatter's
password; the next social sign-in then links.

**`social.unverifiedHolder: 'replace'` lets the provider's proof be that first
proof.** Where anyone can create an unverified account for an address (open
sign-up, a sign-in code that creates the user), the refusal above locks the
real owner out of a provider sign-in for as long as the account stays
unverified. With `'replace'`, a sign-in whose provider vouches for the e-mail
takes the account over: the first proof of an e-mail runs (the password, the
avatar, the second factor, the passkeys, the API keys and every session go; the
e-mail is verified), the social accounts linked to it are deleted, sessions are
swept again, then the account is linked and signed in, with `replaced: true` on
the answer.
**Only for providers whose `emailVerified` you trust for that address**: a
provider that vouches wrongly hands the unverified account over. A function
`(holder, profile) => 'refuse' | 'replace'` decides per provider and address
(`profile.provider`, `profile.email`); anything but `'replace'` refuses. A
verified holder is never replaced, and a provider that does not vouch never
replaces.

**One provider account links to one user per instance**, whatever the type:
the second is `SOCIAL_ACCOUNT_TAKEN`. One Google account cannot be both a
patient and a staff member.

**Check `result.stepUp` when a step-up matters.** A plain flow and a flow
started with `stepUp` complete at the same callback, so a visitor can swap a
plain cookie into it: it is genuine, and signs in with `stepUp: null`. Allow
the sensitive action only when `result.stepUp !== null`. A flow that asked for
a step-up and did not get it never reaches you as a sign-in: it is
`SOCIAL_STEP_UP_UNMET`, and a provider that reports no `acr` or `authTime` is
refused, not trusted (`acr_values` is only a request). `maxAge: 0` means
"within about a minute" (60 s of tolerance each way, on the core's clock). A
provider without `supportsStepUp` (GitHub, a plain OAuth one) cannot be asked.

**`LAST_SIGN_IN_METHOD` is checked, not locked.** It counts a password, the
user's other links and, on a type with no password, a verified e-mail. Two
concurrent unlinks of a user's last two links can both pass.

**`social.signUp` exists only on a type whose login is its e-mail** (no
password, or `password.login` naming the e-mail field): any other is refused at
compile time, and a `TypeError` at wiring.

**A type that configures `social` needs the `socialLinks` slot**, else
`janus()` throws a `TypeError` naming the type. `createMemoryStores()` has it.

**`social.link` takes the `Authenticated` session**, not a `UserRef`: freshness
belongs to the session, and an older one than `social.freshWithin` (`'10m'`)
is `STEP_UP_REQUIRED`. Pass the same `current` to `complete`.

**Events carry the provider, never the account id.** Keep `accountId` out of
logs too; `PROVIDER_ERROR`'s `reason` is for logs, never for a response body.

**A passkey challenge is spent by `register`, verified or not.** One challenge
makes one attempt: a response that does not verify costs the challenge, and the
page asks for new options. A bad name, a stale session and a user without an
active TOTP are refused before it is spent. Keep `challenge` with the user —
the page's state or a short-lived cookie — and send it back with the browser's
answer; it is not secret, it is single-use.

**`confirmPasskey` answers a refusal as a code that does not match.** A wrong,
unknown or other user's credential, a counter that went backwards and a
response that does not verify are all `CODE_INVALID` with `attemptsLeft` —
the visitor learns nothing more, and `passkeyOptions` is the only place the
user's credential ids appear (answer it only to someone who proved the first
factor, which `signIn` just checked). The WebAuthn challenge is derived from
the first sealing key: rotating the keys between `signIn` and the assertion
(a five-minute window) refuses that one sign-in, and the user signs in again.
A counter regression is not a lockout: listen to `user.passkeyCloneSuspected`
and decide (notify the user, remove the passkey).

**`stepUp.request(user)` is still the app's code.** A passkey step-up is asked
for with `{ via: 'passkey' }`; a user with no passkey is refused
(`SECOND_FACTOR_NOT_ENROLLED`) rather than silently sent a code (so is a user with no active TOTP, unless `passkeys.firstFactor` is on: then the passkey alone steps up, with user verification required). It exists on
types with an e-mail, like every step-up, and only counts its challenge's five
attempts, not the per-user window the app's codes share.

**Disabling the TOTP removes the user's passkeys.** A passkey only stands
beside an active TOTP, so `secondFactor.disable` (and a first proof that
removes an active TOTP) deletes them all and sends one `user.passkeyRemoved`
each. A user holds at most `passkeys.maxPerUser` (10) passkeys:
`register` refuses the next with `PASSKEY_LIMIT` (409) before it spends the
challenge.

**`rpId` and `origins` are a promise to the browser.** A credential made for
`example.com` is useless from another domain, and changing `rpId` later strands
every registered passkey. Each origin must be on `rpId` (the same host or a
subdomain) and `https`, except `http://localhost`, `http://<name>.localhost` (such as `http://tenant.app.localhost`) and `http://127.0.0.1` (any port) for development.

**An SMS costs money, and `janus` limits only per number.** A
`phoneCode.request` is counted per phone number (five per 10 minutes, the mail
throttle's numbers) and never sees an IP address, so one client asking for many
numbers is not counted: rate-limit the route per client yourself, and answer it
the same page whether it issued a code or not. Give `request` an
international number — `+33612345678`, not `0612345678`, which is
`USER_INVALID` — and note that a phone code and an e-mailed code are **one live
code per user** by default: asking for either stops the other working
(`signInCode: { live: 'all' }` changes that for both). `phoneVerified` is
set by `janus` and exists only on a type with `phone`, which may not declare
it; over Drizzle, `defineJanusTables({ phone: true })` and its migration come
first. On a type with an e-mail too, the phone field must be optional: an
unproved number is detached by the other channel's proof, and an e-mail-proved
account cannot prove its phone by signing in with it. See [the phone code
guide](docs/guide/phone-code.md).

## Documentation

- **`invitations.acceptAs` trusts `user`.** It is who joins: take it from the
  session (`authenticate`), never from the request body, or whoever holds a code
  accepts for that account.

- [Guides](docs/README.md) — one page per area, every option with an example
- [Account avatars](docs/guide/avatars.md) — the upload, remove and proxy routes, who may see an image, and the failure order
- [Devices](docs/guide/devices.md) — a sign-in from a new device: the token, the cookie, the notice
- [Several issuers](docs/guide/issuers.md) — one `janus()` instance per tenant in one process: `createJanusIssuers`, the resolve and build, version rebuilds, the bounded cache
- [Invitations](docs/guide/invitations.md) — inviting into an organization: issue, resend, revoke, list, preview and accept, the e-mail link, the errors and the traps
- [Migrating invitations](docs/guide/migrating-invitations.md) — importing an older system's invitation history: the field mapping, dry run, re-running and what keeps it
- [Sign-in codes by phone](docs/guide/phone-code.md) — a code the application sends by SMS: E.164 numbers, signing up on the first code, the phone proof, the errors and a test
- [Merging two accounts](docs/guide/account-merge.md) — `copyCredentials`: copy a user's password, authenticator, passkeys and social links to a user of another instance
- [Passkeys](docs/guide/passkeys.md) — registering, listing, renaming and removing a second-factor passkey: the configuration, the two-step registration, freshness, the errors and a test with a fake verifier
- [Social sign-in](docs/guide/social.md) — the flow, every sign-in case, linking, writing a provider, a test with a fake
- [Troubleshooting](docs/troubleshooting.md) — by the error message you see
- [Roadmap](docs/roadmap.md) — what is next, and what is not planned

## Type safety, counted

**Four hundred and eleven plausible mistakes, four hundred and eleven refused at compile time — and
two gaps, named.**

The lists are typechecked and never run, with one `@ts-expect-error` per
mistake beside the shapes that must keep compiling. Two are single files:
`test/types/refusals.ts` (sixteen, on the shared vocabulary) and `test/types/issuers.ts` (four, on `createJanusIssuers`: no `resolve`, no `build`, a numeric `version`, an instance read without its `null`). The other four
are folders with one file per behaviour: `test/types/port/` (fifty, on
the identity stores' port, from the point of view of the person implementing
it), `test/types/auth/` (two hundred and fifty-seven, on `janus()`, from the point of view of
the application — thirteen of them on the second factor, three on sign-in codes,
five on user events, four on step-ups, six on the sign-in throttle, five on the mail throttle, three on the second-factor throttle, four on
sign-in links, six on devices, seven on reading and writing users (two of them on `findMany`), five on requests in two steps, three on signing in on the application's proof, three on finding a user by e-mail, two on revoking the e-mailed sign-ins of an address, three on proving an e-mail on the application's proof, six on changing an e-mail, sixteen on confirming a link at the root of several types and binding it to a user, twelve on the wiring of `janus()` (reserved type names included), six on signing up and in, four on `findOrCreate`, five on avatars, five on verified sign-up, two on the cut-off of `signOutEverywhere`, twenty-two on API keys, four of them on a system call (a missing actor, a member's principal, a lifetime not listed, no service block) and one on a member-shaped `authorizeSystem` (five on scopes, bound objects and expiry notices, eight on editing and rotating a service key: among them a lifetime given with an exact expiry on creation or rotation, neither on creation, and an expiry that is no Date), thirty-five on invitations — an `acceptAs` with no user, with a password or read for a session token, a `beforeAccept` that answers an object, a user type with no e-mail, a login that is not the e-mail, several types and no `type`, a `type` that is none of them, `accept` without the block, a `get` without its `scope`, a numeric `id`, an `issue` that leaves `invitedBy` out, a `ref`, `order`, `status`, `role` or `lapsed` of the wrong type, a `by` that is no string on `revoke` or `resend`, a list of types with an unknown name, a login that is not the e-mail or no e-mail, an empty list, a name listed twice, and an `issue` whose `type` is not a string, is none of the listed types or is missing with several types, and an `importHistory` record that is accepted without `acceptedAt`, revoked without `revokedAt`, of an unknown status, with no `key`, with a `type` that is not listed or a `createdAt` that is a string, and a `dryRun` that is no boolean — twenty-three on passkeys, six on the magic-link switch and on which codes and links stay live, and ten on codes sent to a phone — a `phone` naming no string field, a required phone beside an e-mail, a schema declaring `phoneVerified`, a sign-up the number alone cannot satisfy, a `signUp` that is no boolean, a `phone` beside `users`, `phoneCode` on a type with no phone, `phoneVerified` read off a user who has none, and a sign-up code's `user` read before its `null` — four on proving a phone from the account: `changePhone` on a type with no phone, a number that is no string, a user that is no reference, and a confirmation with no request — and ten on signing up by an e-mailed code or link: a `signUp` that is no boolean, a hook that answers a string, `signUp` beside `users`, a schema the e-mail alone cannot satisfy, a login that is not the e-mail, a type with no e-mail, `live` and `enabled` set per type, a sign-up code's `user` read before its `null`, and `created` read on a type that does not sign up) `test/types/social/` (twenty-four, on `auth.social`: a `satisfiesSecondFactor` that is no boolean, a `social` block with neither providers nor a resolver, an `unverifiedHolder` that is an unknown word or a function answering a boolean, a `resolveProvider` that answers a name or undefined, or is not async, a step-up whose `acrValues` is a string, whose `maxAge` is no number, that asks for nothing or that has a third key, a misspelled provider, a type without social, social without an e-mail, a `signUp` on the wrong login or answering the wrong fields, a link given a bare user and a result switch missing a status and a `linked` result read for a session token) and `test/types/permissions/` (sixty, on the
permission model and the questions asked of it). The rule comes from
`nxgt-data`, and so does the reason to distrust the claim without the files:
when it was last measured on `@softistx/mongo`, *seven of twelve plausible
mistakes still compiled*. A count that goes down is a visible regression.

Refusing a wrong name is half of it; offering the right ones is the other.
`src/permissions/completions.model.spec.ts` asks the TypeScript language
service — the one every editor asks — what it completes inside `defineModel`:
subject types and subject sets in a relation, subject types in `fromField`,
relations, permissions and arrows in a rule and in `when`; and
`completions.questions.spec.ts`, in the questions, what `can`, `list` and
`grant` accept for the object's type. The first also checks that a wrong
name's error lists the names it could have been.

The gaps, since a measurement that only reports wins is not a measurement:

- `'30 m'` **satisfies `Duration`**, because TypeScript's `${number}`
  placeholder tolerates trailing whitespace inside the number.
  `parseDuration` refuses it, and `duration.spec.ts` asserts that.
- **`can()` and `list()` accept `{ type: 'staff', id, relation: 'managers' }`
  written out** on a user type that is also an object type, and ask about that
  one user — `grant()` and `revoke()` refuse it (case 42). The anonymous
  `null` their subject also takes turns off TypeScript's check of the object
  literal, and a check of its own would refuse a user whose schema has a
  `relation` field. `engine.user-objects.spec.ts` asserts the run time reads it as the
  user. Write the set with `setOf`.

Each is written down rather than omitted.

## Licence

MIT
