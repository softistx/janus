# Users — `janus()`

This page is for wiring `janus()` and managing users with it: the
configuration, one or several user types, and every method a user type
answers. It is the **identities** side, usable alone: nothing here needs
[permissions](permissions.md), and `@softistx/janus` loads none of their code. Sessions have [their own page](sessions.md), and so do the
[e-mail flows](email-flows.md) and [password hashing](passwords.md).

```ts
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';

const User = z.object({ email: z.email(), name: z.string() });

export const auth = janus({
	user: User,
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

const { user, session, token } = await auth.signUp({
	email: 'ada@example.com',
	name: 'Ada Lovelace',
	password: 'correct horse',
});
user.email;        // the schema's own field, at the top level
user.type;         // 'user'
session.expiresAt; // Date
token;             // handed back once: the store holds only its sha256
```

`createMemoryStores()` is the reference store, for tests and for trying the
package. In production, pass an adapter's stores, such as
`createMongoStores(db)` from `@softistx/janus-mongo`.

```ts
function janus<const C extends JanusConfig>(config: C & Checked<C>): Janus<C>;
```

`janus()` is **synchronous and does no I/O**. It checks that every store
answers every method of the port, and connects to nothing. A configuration it
cannot use is refused with a bare `TypeError` at that call, before any request
arrives.

## What a user is

A user is **your schema's fields at the top level**, plus what `janus` sets:

```ts
interface UserBase<Type extends string = string> {
	readonly id: Id;               // a UUIDv7 the core minted
	readonly type: Type;           // 'user', or the name you gave the type
	readonly emailVerified: boolean;
	readonly active: boolean;
	readonly hasPassword: boolean; // the hash itself never reaches a user
	readonly hasSecondFactor: boolean; // an active second factor: signIn asks for a code
	readonly avatar: { id: string; updatedAt: Date } | null; // null until the application sets one
	readonly version: number;      // one more on every write
	readonly createdAt: Date;
	readonly updatedAt: Date;
}
type User<Type extends string = string, Fields = object> = Readonly<Fields> & UserBase<Type>;
```

A schema that declares one of those keys, or `password`, is refused at compile
time. `avatar` is `{ id, updatedAt } | null`: janus keeps only the opaque `id`
the application chose, and the image lives in the application's own storage — see [account avatars](avatars.md). A schema is any [Standard Schema](https://standardschema.dev) (Zod 4,
Valibot, ArkType), and its output must be JSON: a schema that produces a
`Date` is refused at compile time, because a `Date` round-trips through one
database and not the next. An optional field left `undefined` is dropped
before the store sees it. A string or a key holding a NUL character (`\u0000`)
or a lone surrogate is refused with `USER_INVALID`, on every adapter: PostgreSQL
keeps neither, so janus refuses them everywhere rather than fail on one. So is
a login your own `password.normalize` function turns into one — a `slice`
that cuts an emoji in half, say.

## Options

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `user` | Standard Schema | — | One user type, named `'user'`. Exactly one of `user` and `users` |
| `users` | `{ [type]: UserTypeConfig }` | — | Several user types. See [Several user types](#several-user-types) |
| `password.login` | a field name | — | The field users sign in with: a **top-level, required string** field. A typo is a compile error |
| `password.normalize` | `'none' \| 'lowercase' \| 'lowercaseTrim' \| 'nfkcLowercaseTrim' \| (value) => string` | `'lowercaseTrim'` | Applied to the login before any store sees it, at sign-up and at sign-in alike |
| `password.minLength` | integer ≥ 1 | `8` | Below it: `PASSWORD_TOO_SHORT` |
| `email` | a field name | `'email'` | The field `verifyEmail`, `resetPassword`, `signInCode` and `magicLink` send to. Without one, those flows are absent from the type |
| `displayName` | a field name | `'name'` | The string field `list({ namePrefix })` and `count({ namePrefix })` search, kept as a folded, indexed `nameKey`. In a several-types config it sits in each type's config. See [searching by display name](#searching-by-display-name) |
| `session.lifespan` | `Duration` | `'7d'` | How long a session lives |
| `session.renewAfter` | `Duration \| false` | `'1d'` | When `authenticate` slides the session. `false` for a fixed lifespan |
| `session.absolute` | `Duration` | none | An absolute cap on a session's life from its sign-in, whatever its use. See [sessions](sessions.md) |
| `schemaVersion` | string | `'1'` | Recorded on every user written. Bump it when the schema tightens |
| `store` | `JanusStores` | — | Required. `createMemoryStores()` or an adapter's |
| `relations` | `RelationStore` | — | The permission store. Wired here, deleting a user deletes every tuple naming them |
| `hasher` | `PasswordHasher` | — | Required as soon as a type has a password. No silent fallback |
| `verifiers` | `PasswordHasher[]` | `[]` | Hashers that only verify: those older hashes were written with |
| `clock` | `Clock` | `systemClock` | `fixedClock()` in tests |
| `cookie` | `CookieConfig` | strict | See [sessions](sessions.md#the-cookie) |
| `tokens.verifyEmail` | `Duration` | `'24h'` | How long a verification token lives |
| `tokens.resetPassword` | `Duration` | `'1h'` | How long a reset token lives |
| `tokens.signInCode` | `Duration` | `'10m'` | How long an e-mailed sign-in code and its challenge live. See [sign-in codes](sign-in-code.md) |
| `tokens.magicLink` | `Duration` | `'15m'` | How long an e-mailed sign-in link lives. See [sign-in links](magic-link.md) |
| `tokens.stepUp` | `Duration` | `'10m'` | How long a step-up's challenge — and its e-mailed code — lives. See [step-up](step-up.md) |
| `signIn.throttle` | `{ attempts?, window? }` or `false` | `{ attempts: 10, window: '15m' }` | Passwords one login may try per window, the right one included, before `signIn` answers `CREDENTIALS_INVALID` with `retryAfter` until the window ends; `changePassword`'s wrong current passwords count in the same budget. `false` counts nothing. See [passwords](passwords.md#password-guessing-is-throttled) |
| `mail.throttle` | `{ attempts?, window? }` or `false` | `{ attempts: 5, window: '10m' }` | E-mails one address (`magicLink`, `signInCode`, `resetPassword` requests) or one user (`verifyEmail.send`, an e-mailed `stepUp.request`, and `changeEmail.send`, which counts the new address too) may ask for per flow and window, before the request throws `MAIL_THROTTLED` with `retryAfter` and issues nothing (the last link or code sent still works). Keep `window` no longer than the shortest `tokens.*` lifetime you use. `false` counts nothing. See [e-mail flows](email-flows.md#requests-that-send-e-mail-are-throttled) |
| `secondFactor` | `{ issuer, keys, challenge? }` | none | A TOTP second factor for every type with a password, and every passwordless type with an e-mail. Changes what `signIn` answers — see [the second factor](second-factor.md#configuration) |
| `devices` | `{ keys }` | none | The keys device tokens are signed with, to tell a sign-in from a new device. Without it, no sign-in may be given a `device` — see [devices](devices.md#wiring) |
| `events` | `UserEventListener` | none | Called with every user event — `user.created`, `user.deleted`, … — after the write, awaited. See [user events](events.md) |

A `Duration` is `'500ms'`, `'30s'`, `'15m'`, `'8h'`, `'7d'`, or a number of
milliseconds.

### `password.login` is checked at compile time

```ts
janus({
	user: z.object({ email: z.email(), nickname: z.string().optional() }),
	// @ts-expect-error — on login: '"emial" is not a required string field; name one of' 'email'
	password: { login: 'emial' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});
```

`nickname` is not offered either: a login read from an optional field is a user
who may have no way to sign in.

### `password.normalize`

```ts
janus({
	user: z.object({ username: z.string() }),
	password: { login: 'username', normalize: 'none' }, // 'Grace' and 'grace' are two users
	store: createMemoryStores(),
	hasher: scryptHasher(),
});
```

A function is accepted, and must be deterministic: the same rule normalises
at sign-up and at sign-in. An e-mail used by the e-mail flows is always
compared lower-cased and trimmed, whatever the login's rule.

## Several user types

```ts
const Patient = z.object({ email: z.email(), birthDate: z.string() });
const Staff = z.object({ username: z.string(), service: z.string() });

export const clinic = janus({
	users: {
		patient: { schema: Patient, password: { login: 'email' } },
		staff: {
			schema: Staff,
			password: { login: 'username', normalize: 'none', minLength: 12 },
			session: { lifespan: '8h', renewAfter: false },
		},
	},
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

await clinic.patient.signUp({ email: 'p@example.com', birthDate: '1990-01-01', password: 'correct horse' });
await clinic.staff.signIn({ username: 'grace', password: 'a long passphrase' });
clinic.types; // readonly ('patient' | 'staff')[]

const current = await clinic.authenticate(request);
if (current?.user.type === 'staff') current.user.service; // narrowed by type
```

Each type carries `schema` and, optionally, `password`, `email`, `session`
and `schemaVersion`, with the defaults above. A login is unique **per type**:
the same e-mail may hold a patient user and a staff user. A type name is
camelCase, and may not be one of `janus()`'s own methods (`authenticate`,
`signOut`, `signOutEverywhere`, `findUser`, `getUser`, `cookie`,
`collectExpired`, `types`, `avatar`, `changeEmail`, `verifyEmail`, `resetPassword`) — a compile error, and a `TypeError` for a
JavaScript caller.

## What each user type answers

In the one-type form these are on `auth` itself; with several types, on
`clinic.patient`, `clinic.staff`.

| Method | Answers | Rejects with |
| --- | --- | --- |
| `create(fields & { password?, active? }, { id? })` | the user; no session. `id` keeps an id you already have — see [below](#keeping-an-existing-id) | `USER_INVALID`, `PASSWORD_TOO_SHORT`, `LOGIN_TAKEN` |
| `find(id)` | the user, or `null` — for a malformed id, an unknown one, or one of another type | |
| `findMany(ids)` | the users, in the order of `ids`, each once; an id `find` answers `null` for is left out — see [below](#several-users-at-once--findmany) | |
| `get(id)` | the user | `NOT_FOUND` |
| `list({ after?, limit?, emailPrefix?, namePrefix?, search? })` | `CursorPage<User>`, in creation order; with `emailPrefix`, only the users whose e-mail starts with it — see [below](#searching-by-e-mail-prefix); with `namePrefix`, only those whose display name does — see [searching by name](#searching-by-display-name); with `search`, only those where every typed word occurs inside the login or the name — see [searching inside words](#searching-inside-words) | `INVALID_CURSOR` |
| `count({ emailPrefix?, namePrefix?, search? })` | how many users the type has, or how many `list` would walk with the same filters, as a number | |
| `update(user, patch, { ifVersion? })` | the user as written; sends `user.emailChanged` when the e-mail changed and `user.phoneChanged` when the phone number did; to move a user to a proved address, use [`changeEmail`](email-flows.md#changeemail) | `USER_INVALID`, `LOGIN_TAKEN`, `EMAIL_CHANGE_NEEDS_PROOF`, `VERSION_CONFLICT`, `NOT_FOUND` |
| `setActive(user, active, { ifVersion? })` | the user as written | `VERSION_CONFLICT`, `NOT_FOUND` |
| `avatar.set(user, { id }, { ifVersion? })` | the user as written, with `avatar: { id, updatedAt }`; the id the user already has writes and sends nothing; else sends `user.avatarChanged` with `formerAvatarId`. Janus keeps the id, never the image: store the bytes first, under a fresh id (`crypto.randomUUID()`) — see [the README](../../README.md#avatars--avatar) | `AVATAR_ID_INVALID` (not a non-empty string of at most 512 characters that every store can keep, before anything is read), `VERSION_CONFLICT`, `NOT_FOUND` |
| `avatar.remove(user, { ifVersion? })` | the user as written, with `avatar: null`; a user with none writes and sends nothing; else sends `user.avatarRemoved` with `formerAvatarId` | `VERSION_CONFLICT`, `NOT_FOUND` |
| `delete(user)` | `true`, or `false` for an unknown id or one of another type | |
| `signInProven(user, { device?, deviceLabel?, amr?, authenticatedAt? })` | **privileged** — after a proof your server verified, such as an invitation token: what `signIn` answers, a session or a second-factor challenge; no credential checked, nothing sent, counted or spent — see [sessions](sessions.md#signing-in-on-your-own-proof--signinproven) | `NOT_FOUND`, `USER_INACTIVE` |

With a `password`, besides:

| Method | Answers | Rejects with |
| --- | --- | --- |
| `signUp(fields & { password }, { device? })` | `{ status: 'signedIn', user, session, token, newDevice, deviceToken }` — `newDevice` always `false`; a first `deviceToken` when given a `device` ([devices](devices.md)) | `USER_INVALID`, `PASSWORD_TOO_SHORT`, `LOGIN_TAKEN` — also when the address's holder proved it before the session was opened, which revokes that session |
| `signIn({ [login]: string, password }, { device? })` | `{ status: 'signedIn', user, session, token, newDevice, deviceToken }` — or, with `secondFactor` configured and the user's factor active, `{ status: 'secondFactor', challenge, expiresAt, userId }`: switch on `status` | `CREDENTIALS_INVALID` — with `retryAfter` once the login is throttled — `USER_INACTIVE`, `HASH_UNSUPPORTED` |
| `findByLogin(login)` | the user, or `null`; the login is normalised first, and one holding a NUL or a lone surrogate is nobody's | |
| `setPassword(user, password, { ifVersion? })` | the user — an admin's call; spends the user's reset links and second-factor challenges still waiting, and signs nobody out; sends `user.passwordChanged` | `PASSWORD_TOO_SHORT` |
| `changePassword(user, { current, next }, { ifVersion? })` | the user — the user's own call; spends the user's reset links and second-factor challenges still waiting; sends `user.passwordChanged` | `CREDENTIALS_INVALID` (`throttled` past the [sign-in throttle](passwords.md#password-guessing-is-throttled), which it counts in), `PASSWORD_TOO_SHORT` |

With an e-mail — the field `email` names, password or not — besides:

| Method | Answers | Rejects with |
| --- | --- | --- |
| `findByEmail(email)` | the user, or `null`; the address trimmed and lowercased as the e-mail flows do, whatever the login; a value that is no address is nobody's — **server-side only**, see [below](#finding-a-user-by-e-mail--findbyemail) | `STORE_FAILED` only |
| `revokeEmailSignIns(email)` | nothing; every unspent sign-in code and magic link of the address is spent, the user's and those sent before anybody held it — see [below](#ending-what-was-e-mailed--revokeemailsignins) | `STORE_FAILED` only |
| `findOrCreate(key, input)` | `{ user, created }`: the holder of `key`, or the user `input()` describes, created; every type with a login or an e-mail — **server-side only**, see [below](#finding-a-user-or-creating-them--findorcreate) | `USER_INVALID`, `PASSWORD_TOO_SHORT`, `LOGIN_TAKEN`, `STORE_FAILED`, and what `input` throws |

With `secondFactor` configured, a type with a password, or with an e-mail and no password, also answers
`secondFactor.enroll`, `activate`, `disable` and `confirm` — see
[the second factor](second-factor.md).

Every method may also reject with `STORE_FAILED`. `update` (when it moves
the e-mail: it spends the user's pending change links), `setPassword` and
`changePassword` (they spend the user's reset links and second-factor
challenges) do that after the write, so a `STORE_FAILED` there may come with
the write already landed — the e-mail moved, or the password changed: a
retried `changePassword` with the old `current` then answers
`CREDENTIALS_INVALID`. A move by `update` also spends the user's sign-in
codes and magic links [before the write](#moving-the-e-mail-ends-what-was-e-mailed):
a `STORE_FAILED` from that step leaves the e-mail as it was. Read the user to
see which happened. A `user` argument is a user or its id
(`UserRef = string | { id: string }`).

```ts
const grace = await auth.create({ email: 'grace@example.com', name: 'Grace', active: false });
await auth.find(grace.id);                         // User | null
await auth.get(grace.id);                          // User, or NOT_FOUND
const renamed = await auth.update(grace, { name: 'Grace Hopper' }, { ifVersion: grace.version });
await auth.setActive(renamed, true);
await auth.findByLogin('  GRACE@example.com ');    // found: normalised as sign-up normalised it
await auth.findByEmail('  GRACE@example.com ');    // found: normalised as the e-mail flows normalise it
await auth.setPassword(renamed, 'a new password');
await auth.changePassword(renamed, { current: 'a new password', next: 'another password' });
await auth.delete(renamed);                        // true
```

### `update` merges, then validates the whole

The patch is spread over the stored fields and the result is checked against
the schema, so a patch can never leave a user the schema would refuse.
Changing the e-mail sets `emailVerified` back to `false`, and moves the login
with it when the e-mail is the login — so the next sign-in by code or link
proves it anew, and [drops the password, the second factor and the avatar, and signs out
every session](magic-link.md#an-account-someone-else-registered). It also
sends a [`user.emailChanged`
event](events.md#telling-the-user-their-password-or-e-mail-changed) carrying
`formerEmail`, the address before — so the notice goes to the inbox the
account just left. A change of case only (`Ada@…` for `ada@…`) is no change,
and sends nothing. A user who holds a factor or a passkey is refused
(`EMAIL_CHANGE_NEEDS_PROOF`, below). To set or clear `emailVerified` alone, as an administrator who checked the address, see [`setEmailVerified`](email-flows.md#marking-an-e-mail-verified-as-an-administrator--setemailverified).

A patch that moves the e-mail of a user who holds a second factor (active or
waiting) or a passkey is refused with `EMAIL_CHANGE_NEEDS_PROOF` and nothing is
written: the new address would be unproved, and its first proof would drop the
factor and the passkeys. Move it with
[`changeEmail`](email-flows.md#changeemail), which proves the new address and
keeps them. A patch that keeps the e-mail, or a user with neither, is
unchanged.

### Moving the e-mail ends what was e-mailed

`update`, and [`changeEmail.confirm`](email-flows.md#changeemail), spend the
sign-in codes and magic links issued to the user — phone codes included, which
are `signInCode` tokens — **before** they write the new address, so a move back
cannot revive one of them: afterwards they are `TOKEN_SPENT`. Adding, replacing
or removing the e-mail is a move; a change of case only is not, and spends
nothing.

- **If the spend fails**, the call rejects with `STORE_FAILED` and the e-mail
  has not changed, though some codes or links may be spent. Call `update` again.
  `changeEmail.confirm` has spent its change link by then, so the user asks for
  a new one.
- **If the write then fails or is refused** (`LOGIN_TAKEN`,
  `VERSION_CONFLICT`), the pending codes and links are gone all the same, and
  the user asks for new ones.
- **A `request` in flight** between the spend and the write can still leave a
  code or link for the old address. It is `TOKEN_STALE` while the user's
  address differs, and the next move, one back included, spends it.

**A sign-up code or link is not issued to the user**, so a move leaves it. One
that [`signUp`](sign-in-code.md#signing-up-on-the-first-code) sent while nobody
held the address — before the account existed, or while the user was away from
it — stays stored under the address. It signs in as the user when the address
is theirs (the new one at once, the old one if they move back), until it
lapses, a code or link of that address is confirmed, or
[`revokeEmailSignIns(address)`](#ending-what-was-e-mailed--revokeemailsignins)
ends it. After a move on a type with `signUp`, call it for both the old and the
new address, and for the old one again before moving the user back to it.

### `ifVersion`

Every write but `delete` takes `{ ifVersion }`. A user who changed since you
read them is `VERSION_CONFLICT`, and nothing is written: read again and retry.
A sign-in that rewrites a stale password hash moves `version` too, so an object
read before that sign-in conflicts — see [passwords](passwords.md#rehash-on-sign-in).

### `delete`

Deletes the user **with every session and one-time token they had**, and
every tuple naming them when `relations` is wired. The user goes first, so an
outage half-way leaves only sessions and tokens that authenticate nobody. It is
idempotent: calling it again finishes the job. A code or link sent to the
address **before** the user existed is not theirs and stays, unless a
confirmation has spent it already: see
[`revokeEmailSignIns`](#ending-what-was-e-mailed--revokeemailsignins). When it deleted the user, it
sends a [`user.deleted` event](events.md) — once, after the sessions, tokens and relation tuples are gone, and even when an outage interrupts removing them;
`create` and `signUp` send `user.created`.

### Keeping an existing id

Moving users in from another system, with their `sub` staying what your
records are keyed by? Pass the id as the second argument of `create`:

```ts
const user = await auth.create(
	{ email: 'grace@example.com', name: 'Grace', password: 'correct horse' },
	{ id: '0192f0c1-7a3e-7c4b-9d21-5b6a1e8f3a07' }, // the id your records already use
);
user.id; // '0192f0c1-…', and `user.created` names it
```

The id must be a lowercase UUIDv7, the shape janus mints (`USER_INVALID`
otherwise), and no user may hold it: a taken id is refused with `LOGIN_TAKEN`,
the conflict a taken login raises, and nothing is written. Without `id`,
janus mints one as before. The fields, e-mail normalisation, logins and
`user.created` are the ones `create` always produces, so an import needs no
write to the store.

Do not run the same import concurrently. The race is between two `create`
calls for the same user, that is the same id, not between the users of a batch:
both can see the id free, and the loser is refused with `LOGIN_TAKEN` after the
winner's write. Run an import from one process, and treat that refusal as
"already imported" when it is the same user.

### Several users at once — `findMany`

A list of rows that each name a user — a staff list showing every member's
account state — reads them in one call, not one `find` per row:

```ts
const rows = await db.staffRows();                       // your own table, 100 rows
const members = await clinic.staff.findMany(rows.map((row) => row.staffId));
const byId = new Map(members.map((member) => [member.id, member]));

const shown = rows.map((row) => {
	const member = byId.get(row.staffId);                // undefined: nobody holds this id
	return { ...row, active: member?.active ?? false, verified: member?.emailVerified ?? false };
});
```

- **Order**: the order of `ids`. A repeated id is answered once, at its first
  place.
- **Absence**: an id `find` would answer `null` for — malformed, unknown, or
  held by a user of another type — is **left out**, never an error. The answer
  may be shorter than `ids`, so match by `user.id`, never by position.
- **Empty**: `[]`, or a list with no well-formed id, answers `[]` without
  reaching the store.
- **Size**: any length. The store is asked 100 ids at a time, one batch after
  another, so no query grows with your list.
- **Failure**: `STORE_FAILED`, never a shorter list. Something other than an
  array is a bare `TypeError`: only your code passes one.
- **Cost**: one query per 100 ids when the users store implements the
  optional `findUsers` — the reference store, `@softistx/janus-drizzle` and
  `@softistx/janus-mongo` do. A store that does not is read with `findUser`,
  **ten at a time**, so a third-party adapter keeps working and never opens
  more than ten reads at once for one call; see
  [writing an adapter](adapters.md#userstorefindusers-optional).

**A GraphQL resolver per row** can batch through a DataLoader of your own —
`@softistx/janus-graphql` loads no users itself:

```ts
import DataLoader from 'dataloader';

// One per request, so nothing is cached across users' requests.
const staffById = new DataLoader(async (ids: readonly string[]) => {
	const found = new Map((await clinic.staff.findMany(ids)).map((u) => [u.id, u]));
	return ids.map((id) => found.get(id) ?? null);
});
```

### Finding a user by e-mail — `findByEmail`

```ts
findByEmail(email: string): Promise<User | null>
// typed by FindByEmailApi<User>, exported from @softistx/janus
```

Every type with an e-mail has it, **with or without a password** — and a
type with no password has no `findByLogin`. It is the lookup an invitation
needs: the person was invited at an address, may already hold an account of
a passwordless type, and is signed in with `signInProven` once your server
verified the invitation and `verifyEmail.proveFirst` proved the address
([sessions](sessions.md#accepting-an-invitation)):

```ts
const clinic = janus({
	users: {
		patient: { schema: Patient, password: { login: 'email' } },
		member: { schema: z.object({ email: z.email(), name: z.string() }) }, // no password, by design
	},
	store,
	hasher,
});

const invitation = await invitations.spend(hash(token), new Date()); // your proof, verified first
if (invitation === null) return notFound();
const member =
	(await clinic.member.findByEmail(invitation.email)) ??
	(await clinic.member.create({ email: invitation.email, name: '' }));
await clinic.member.verifyEmail.proveFirst(member); // before signInProven: it revokes every session
await clinic.member.signInProven(member);
```

Do not declare a `password` on such a type to get `findByLogin`: it would
open `signIn`, `resetPassword` and the password changes on a type that has
none by design.

- **The holder the e-mail flows find.** The address is trimmed and
  lowercased — the rule every e-mail follows, whatever the type's
  `password.normalize` — and compared with the stored e-mail. On a type that
  signs in with a username, the user is found by their e-mail, and a
  username that only looks like an address is nobody's:
  `magicLink.request`, `signInCode.request` and `resetPassword.request`
  would find the same user, or nobody.
- **Per type.** The same address may hold a patient and a member; each
  type answers its own, and `null` for the other's.
- **Inactive users are answered**, as by `find`. `signInProven` then
  refuses them with `USER_INACTIVE`.
- **Nothing counted, issued or written.** Neither the mail throttle nor the
  sign-in throttle counts it, so it answers past both, and leaves both as
  they were. The store is read once, by `findUserByLogin`.
- **A value that is no address is nobody's.** Not a string, empty once
  trimmed, or holding a NUL or a lone surrogate: `null` without asking the
  store — as `find` answers a malformed id, never a throw, since the value
  may come from a request.
- **An outage is `STORE_FAILED`**, never `null`: a lookup that could not
  ask is not an absence.
- **Server-side only.** It answers whether an account exists, at once and
  with no throttle. Never call it on an address a visitor typed into an
  anonymous route; call it on the address your own proof holds.
  `@softistx/janus-telemetry` traces it as `janus.<type>.findByEmail`, with the
  `user.id` it found and never the address.

### Ending what was e-mailed — `revokeEmailSignIns`

```ts
revokeEmailSignIns(email: string): Promise<void>
// typed by RevokeEmailSignInsApi, exported from @softistx/janus
```

Every type with an e-mail has it. It spends every unspent sign-in code and
magic link of one address, so that none of them signs anybody in: those of the
user who holds it, and those sent **while nobody held it**, by a type with
[`signUp`](sign-in-code.md#signing-up-on-the-first-code). The second kind is
held under the address, so no user id and no `store.tokens` call of yours
reaches it. Call it when an address must stop signing in:

```ts
await auth.setActive(user, false);          // first: nothing new is sent to them
await auth.signOutEverywhere(user);         // their sessions are not this method's
await auth.revokeEmailSignIns(user.email);
```

- **The address is read as a request reads it**: trimmed and lowercased.
- **It answers nothing**, and the same way for a user's address, an inactive
  user's, nobody's and one your `signUp` function refuses. A value no store can
  keep, such as one holding a NUL, is nobody's.
- **It ends what is stored when it runs.** A `request` in flight may write a
  code or link after it, so stop the address first (`setActive`, or refuse it
  in your `signUp` function), and call it **again before letting it back**. An
  account created while the revoke runs, that then asks for a link, is the same
  case, and the same steps cover it.
- **While the first `secondFactor` key is being rotated**, a revoke reaches only
  the sign-up tokens issued under the key this instance uses first: call it
  again once every instance runs the new key.
- **A confirmation that already spent its token finishes.** No session and no
  second-factor challenge is ended: `signOutEverywhere` does the sessions.
- **After `delete`**, a code or link sent before the user existed, and not
  spent since, is still stored, and creates the user again on a type with `signUp`. `delete` spends
  only what was issued to the user, so call this too.
- **Phone codes of the user are spent with the e-mailed ones**: they are
  `signInCode` tokens. A code sent to a number nobody holds is untouched.
- **Nothing else is**: verification, reset, e-mail change and step-up tokens
  are left as they are.
- **A move of the e-mail spends only what was issued to the user**: `update`
  and `changeEmail.confirm` need no call for those codes and links. A sign-up
  code or link of the old or the new address is not one of them: on a type with
  `signUp`, call this for both addresses after a move, [as said
  there](#moving-the-e-mail-ends-what-was-e-mailed).
- **The holder is looked up by the address you give.** An address the user no
  longer has reaches only what was sent while nobody held it.
- **It rejects with `STORE_FAILED` only.** Some may then be left: call again.

### Finding a user, or creating them — `findOrCreate`

```ts
findOrCreate(
	key: string,
	input: () => Fields | Promise<Fields>, // what create takes
): Promise<{ user: User; created: boolean }>
// typed by FindOrCreateApi<User, Fields>, exported from @softistx/janus
```

The accept step of an invitation, without the race between `findByEmail`
and `create`. The `key` is looked up as the type's own lookup would: the
login on a type with a password, the e-mail on a type without one — so a
type with neither has no `findOrCreate`. A user found, inactive or not, is
answered `{ user, created: false }` and `input` is never called:

```ts
const invitation = await invitations.spend(hash(token), new Date()); // your proof, verified first
if (invitation === null) return notFound();
const { user, created } = await clinic.patient.findOrCreate(invitation.email, () => {
	if (body.password === undefined) throw new Error('a password is required'); // refused before any write
	return { email: invitation.email, birthDate: body.birthDate }; // no password: proveFirst would drop it
});
await clinic.patient.verifyEmail.proveFirst(user);          // drops what a squatter left
if (typeof body.password === 'string') await clinic.patient.setPassword(user, body.password); // set once, here
```

- **`input` runs only on an absence, and may refuse.** What it throws
  propagates, and nothing is written.
- **The key is a string.** Any other value is `USER_INVALID` before `input`
  is called.
- **The input names the key.** After validation its login (its e-mail, on a
  type with no password), normalised, must equal the normalised `key`; if it
  does not, the call rejects with `USER_INVALID` before the write.
- **Created exactly as `create` creates**: validation, hashing, the password
  policy, `user.created`. The event is sent only when this call created.
- **A lost race answers the winner.** If the write meets `LOGIN_TAKEN`, the
  key is read once more: found, it is `{ user, created: false }`; still
  absent, the `LOGIN_TAKEN` is rethrown.
- **A key that is no storable string** is nobody's, as for `findByLogin`, and
  goes through `input` and the creation, which refuses it with `USER_INVALID`.
- **Server-side only**, an account-existence oracle like `findByEmail`.

### Paging every user

```ts
let cursor: string | null = null;
do {
	const page = await auth.list({ after: cursor, limit: 100 });
	for (const user of page.items) console.log(user.email);
	cursor = page.nextCursor;
} while (cursor);
```

`limit` defaults to 20 and is capped at 100. A page carries no `total`; ask
[`count`](#searching-by-e-mail-prefix) for one where you show it.

### Searching by e-mail prefix

An admin list that searches as one types passes the start of an address.

```ts
const page = await auth.list({ emailPrefix: 'Ad', limit: 20 }); // ada@…, adam@…
const total = await auth.count({ emailPrefix: 'Ad' });           // the pager's total
```

- **Case-insensitive.** The prefix is lowercased and trimmed like every e-mail
  before a store sees it, so `'AD'`, `' ad '` and `'ad'` ask the same thing.
- **A prefix, not a pattern.** `.`, `+`, `%`, `_` and `*` match themselves:
  `emailPrefix: 'a.b+'` finds `a.b+tag@example.test` and nothing else.
- **Index-backed in every official users store.** The stores compare the prefix
  with the type's logins, which are already normalised: MongoDB reads the
  `{ type, logins }` index as a range, PostgreSQL the `logins` primary key
  `(type, login)` (`collate "C"`, so `like 'prefix%'` is a range scan).
- Nothing, `''` or a blank string means no filter. A prefix no user can
  hold (a NUL character, half a surrogate pair) lists nothing and counts `0`
  without reaching the store. A prefix that is not a string throws a
  `TypeError`.
- The cursor is the last id, so a page after `after` keeps the same order
  with or without a prefix. Pass the same `emailPrefix` on every page.
- A type that signs in with a **username** stores that too as a login, so
  the prefix matches a username as well as an e-mail.
- `count` is a separate read, exact at the instant of the read; it can differ
  by a user from a list read a moment before or after.

### Searching by display name

A picker that finds people by the start of their name passes `namePrefix`,
beside or instead of `emailPrefix`.

```ts
const page = await auth.list({ namePrefix: 'ada l', limit: 20 }); // Ada Lovelace, …
const total = await auth.count({ namePrefix: 'ada l' });
const both = await auth.list({ namePrefix: 'ada', emailPrefix: 'ada@' }); // both must hold
```

```ts
janus({ displayName: 'fullName', // … the rest of the config });
```

- **The name is a schema field.** `name` by default; a type whose schema calls
  it `fullName` says so with `displayName: 'fullName'` (on `janus()` for one
  type, in the type's config for several). A user whose schema leaves the
  field out, or holds anything but a string there, has no name: `namePrefix`
  never finds them.
- **Case-insensitive, plain text.** Name and prefix are folded alike: NFKC,
  lowercased, runs of white space as one space, trimmed, first 128 characters.
  `'ADA   l'` finds `Ada Lovelace`; `.`, `%`, `_` and `*` match themselves.
- **A prefix of the whole name**, not of a word: `'lovelace'` does not find
  `Ada Lovelace`.
- **Index-backed.** The core writes the folded name as `nameKey` on the user
  record, again on every `update` that changes the fields. MongoDB reads the
  `{ type, nameKey }` index and PostgreSQL `users_type_name_key`
  (`collate "C"`, `like 'prefix%'`) as ranges.
- **Same rules as `emailPrefix`**: nothing, `''` or a blank string filters
  nothing; a prefix no user can hold lists nothing; a prefix that is not a
  string throws a `TypeError`. The cursor is the last id and binds to no
  filter, so pass the same `namePrefix` (and `emailPrefix`) on every page.
- **Users written before `nameKey` existed** are found by name only after
  their next write that sets fields. Backfill them once:
  [PostgreSQL](https://github.com/softistx/janus/blob/develop/packages/janus-drizzle/docs/guide/migrations.md#to-024-a-name-key-on-users),
  [MongoDB](https://github.com/softistx/janus/blob/develop/packages/janus-mongo/docs/guide/sync.md#backfilling-name-keys).

### Searching inside words

A console's search box, where someone types `artin` for `martin@example.test`,
a domain, or a surname in the middle of a name, passes `search`. It is
additive: `emailPrefix` and `namePrefix` stay as they are, and all the filters
given must hold.

```ts
await auth.list({ search: 'lace ada', limit: 20 }); // Ada Lovelace: any order
await auth.list({ search: 'élodie example' }); // the name, and the domain of the login
const total = await auth.count({ search: 'lace ada' });
```

- **Words.** The text is folded (NFKD with the accents dropped, lowercase,
  ligatures spelled out: `Élodie`, `ELODIE` and `elodie` are one word, `cœur`
  is `coeur`) and split on white space. At most **4 words** count, each cut at
  64 characters; the rest are ignored.
- **Anywhere inside.** Each word must occur inside one of the user's logins
  (an e-mail or a username) or inside the display name, whatever the position.
  The words are ANDed in any order, and one word may match the login while
  another matches the name.
- **Plain text.** `.`, `+`, `%`, `_`, `\`, `*` and `(` match themselves.
- **A scan.** Unlike the two prefixes, it reads the users of the type; it is
  for a search box, not for a lookup on every request. The name is the one
  [display name](#searching-by-display-name) searches, so users written before
  `nameKey` existed are found by their logins only until they are backfilled.
- **Same rules as `emailPrefix`**: nothing, `''` or a blank string filters
  nothing; a word no user can hold lists nothing; a search that is not a
  string throws a `TypeError`; the cursor is the last id, so pass the same
  `search` on every page.

### Across types

`findUser(id)` and `getUser(id)` are on the instance itself and find a user
whatever their type; the answer is a union narrowed by `user.type`.

## A sign-up route

A fetch-style handler — the shape Bun, Hono and most frameworks hand you:

```ts
import { JanusError } from '@softistx/janus';

export async function signUpRoute(request: Request): Promise<Response> {
	const body = (await request.json()) as { email: string; name: string; password: string };
	try {
		const { user, session, token } = await auth.signUp(body);
		return Response.json(
			{ id: user.id },
			{ status: 201, headers: { 'Set-Cookie': auth.cookie.serialize(token, session) } },
		);
	} catch (error) {
		if (!(error instanceof JanusError)) throw error;
		switch (error.code) {
			case 'USER_INVALID':
				return Response.json({ issues: error.issues }, { status: 400 });
			case 'PASSWORD_TOO_SHORT':
				return Response.json({ minLength: error.minLength }, { status: 400 });
			case 'LOGIN_TAKEN':
				return Response.json({ error: 'taken' }, { status: 409 });
			default:
				throw error; // STORE_FAILED: your 503
		}
	}
}
```

Validate the body's shape yourself in a real route; `janus` validates the
fields against your schema, not that `password` is a string.

## See also

- [Sessions](sessions.md) — `authenticate`, the cookie, signing out
- [User events](events.md) — what `create`, `signUp`, `update`, `setPassword`, `changePassword` and `delete` send
- [Errors](errors.md) — every code, and the status it deserves
- [Writing an adapter](adapters.md) — the identity stores behind `store`
