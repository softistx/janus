# Writing an adapter — the ports and `@softistx/janus/conformance`

This page is for putting `janus()` or `permissions()` on a database of your
choice: the two ports you implement, the rules they carry, and the conformance
suites that check an implementation keeps them. If you only use an existing
adapter, such as `@softistx/janus-mongo`, you do not need it.

```ts
import { describe, it } from 'bun:test';
import { describeJanusStores } from '@softistx/janus/conformance';

// Yours: myStores(db) builds your adapter's stores, freshDatabase() an empty
// database with a way to make one command fail.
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

## The two ports

| Port | Taken by | Methods |
| --- | --- | --- |
| `JanusStores` — `{ users: UserStore, sessions: SessionStore, tokens: TokenStore, socialLinks?: SocialLinkStore, passkeys?: PasskeyStore }` | `janus({ store })` | 6 (+ 1 optional) + 7 (+ 1 optional) + 5 (+ 1 optional) + 5 (+ 1 optional) (the optional `socialLinks` slot) + 7 (the optional `passkeys` slot) |
| `RelationStore` | `permissions({ store })`, `janus({ relations })` | 6 (+ 1 optional) |

They are separate on purpose: an application that only authenticates
implements nothing for permissions, and each of the three user slots may come
from a different adapter — users in one database, sessions and tokens in
another:

```ts
janus({
	user: User,
	password: { login: 'email' },
	store: { users: mongo.users, sessions: other.sessions, tokens: other.tokens },
	hasher: scryptHasher(),
});
```

The seam is where atomicity is not required: a user and their password are one
record, a session is derived state, a token is ephemeral.

### `UserStore`

```ts
interface UserStore {
	readonly phoneProof?: true; // optional: the store keeps phoneVerifiedAt
	insertUser(record: UserRecord): Promise<UserRecord>;
	findUser(id: Id): Promise<UserRecord | null>;
	findUsers?(ids: readonly Id[]): Promise<readonly UserRecord[]>; // optional: one query for many ids
	findUserByLogin(type: string, login: string): Promise<UserRecord | null>;
	listUsers(page: UserPageRequest): Promise<CursorPage<UserRecord>>;
	countUsers(filter: UserFilter): Promise<number>;
	updateUser(id: Id, patch: UserPatch, ifVersion: number): Promise<UserRecord>;
	deleteUser(id: Id): Promise<boolean>;
}
```

- `insertUser` is **idempotent under retry**: a user with this `id` already
  stored is answered as stored. A login held by another user of the same type
  rejects with `StoreConflict('login', …)`, from the database's own unique
  constraint, carrying `login` and `userType` — never the login in its
  message, which the conformance suite checks. It must echo `createdAt`,
  `logins`, `fields` and, when set, the `password` hash as written, key order
  aside: `create(…, { id })` tells its
  own write from another user's by them.
- `updateUser` writes **only if the stored version is exactly `ifVersion`**,
  and never replaces a record whole: a field the patch does not name is left
  as it is. It rejects with `NotFoundError` for an unknown id — the one
  absence on the port that throws, because an update always follows a read —
  and `StoreConflict('version', …)` when the version moved.
- `listUsers` pages in ascending id order; `after` is the last id of the
  previous page, already checked by the core. `UserPageRequest` extends
  `UserFilter` (`{ type, loginPrefix? }`): with a `loginPrefix`, list only the
  users holding **a login that starts with it**, byte for byte. The core has
  normalised it already (an e-mail is lowercased and trimmed), so fold no case.
  It is **text, not a pattern**: escape `.`, `+`, `%`, `_` and `\` for your
  database, and answer it from the unique login index, never a scan —
  MongoDB with an anchored `$regex` on `{ type, logins }`, PostgreSQL with
  `like 'prefix%'` on a `collate "C"` `(type, login)` key. The conformance
  suite lists with `.`, `+`, `%`, `_`, `\` and `*` in the prefix.
- `UserFilter.namePrefix` does the same for **`UserRecord.nameKey`**, the
  display name the core already folded (NFKC, lowercase, white space
  collapsed, 128 characters): keep the users whose `nameKey` starts with it,
  byte for byte, **and** the `loginPrefix` when both are given. Store
  `nameKey` verbatim and absent when the record has none (a patch's
  `nameKey: null` removes it, an absent one leaves it); index `(type,
  nameKey)` — MongoDB `{ type, nameKey }` with an anchored `$regex`,
  PostgreSQL a nullable `collate "C"` column with `like 'prefix%'`. A store
  that ignores `namePrefix` lists everyone, so the conformance cases
  `users.namePrefix`, `users.namePrefix.literal` and `users.nameKeySlot`
  check it.
- `UserFilter.search` is a list of 1 to 4 words, already folded by the core
  (lowercase, no accent, ligatures spelled out): keep the users where **every**
  word occurs anywhere inside one of the `logins` or inside the `nameKey`,
  together with the other filters. The stored text is not folded, so compare
  with the stored text folded alike (the memory store applies `foldSearch` to
  it), or match `searchPattern(word)`, a regular-expression source that also
  accepts each letter's accented spellings and escapes the word. MongoDB uses
  an unanchored `$regex` per word on `logins` or `nameKey`, ANDed; PostgreSQL
  `~` on the `name_key` or on a login. It is a scan, so no index is needed.
  The conformance cases `users.search` and `users.search.literal` check it.
- `countUsers` answers how many users `listUsers` would walk with the same
  filter, exactly, `0` for none.

#### `UserStore.findUsers` (optional)

What `findMany` asks for: the users holding these ids, **in one query**.
Leave it out and nothing breaks — `findMany` reads with `findUser` instead,
ten at a time — so implement it when your database can answer a list of ids
in one round trip.

- **Whatever their type**, as `findUser`: the core keeps the type's own users,
  and puts them back in its caller's order. Answer them **in any order**.
- **An id nobody holds is left out.** An absence is a shorter list — `[]` when
  nobody holds any — never `null`, never a rejection.
- **A failure throws**, as everywhere on the port (rule 2). Answering `[]` for
  an outage tells the application those users do not exist.
- The core calls it with **1 to 100 distinct, well-formed ids**, never an
  empty list, and reads a longer list in several calls one after another — no
  `IN` grows past 100.

```ts
import type { UserStore } from '@softistx/janus';

// PostgreSQL through Drizzle — @softistx/janus-drizzle's, in one statement
findUsers: async (ids) =>
	(await db.select().from(users).where(inArray(users.id, [...ids]))).map(toUser),

// MongoDB — @softistx/janus-mongo's, in one query
findUsers: async (ids) =>
	(await collection.find({ _id: { $in: [...ids] } }).toArray()).map(toUser),
```

`janus()` reads its presence once (`StoreCapabilities.findUsers`), and refuses
a `findUsers` that is there but not a function with a `TypeError`: a value in
the wrong place is a wiring mistake, not an absent capability. The suite's
`users.findUsers`, `users.findUsersNone` and `outage.findUsers` cases check it,
and are skipped with their reason for a store that leaves it out.

#### `UserStore.phoneProof` (optional)

What a user type with a `phone` needs
([codes sent to a phone](phone-code.md)): **`UserRecord.phoneVerifiedAt`**,
when the user proved their number, kept verbatim. Set `phoneProof: true` on
the users store once it does; `janus()` refuses a type with a `phone` over a
store that does not say so, with a `TypeError`, so a store that would drop the
field never runs the first proof of a number again on every code.

- Store it as written, and **absent when the record has none**: a patch's
  `phoneVerifiedAt: null` removes it, an absent one leaves it — `nameKey`'s
  rule. A record written before the field existed reads without it.
- The number itself is in `fields` and among the `logins`, already in E.164
  (`+237600000001`): no index of its own.
- A code sent to a phone is a `signInCode` token whose `address` is the number;
  before its user exists, its `userId` is a keyed hash of the type and the
  number, not a user id. Keep both verbatim, as for any token.

`janus()` reads it once (`StoreCapabilities.phoneProof`). The suite's
`users.phoneVerifiedAtSlot` and `users.phoneVerifiedAtAbsent` cases need it,
and are skipped with their reason without it; `users.phoneLogin` and
`tokens.phoneAddress` run on every store. `createMemoryStores()` and
`@softistx/janus-mongo` set it; `@softistx/janus-drizzle` sets it over
`defineJanusTables({ phone: true })`, whose `users` has the column.

#### `UserRecord.socialLinksSince`

**Every users store keeps it.** It is when a social provider's proof
[replaced an unverified holder](social.md#an-unverified-user-holds-the-e-mail),
and a social link older than it is refused.

- Store it as written, to the millisecond: add the column or property (and, for
  a store with a validator or a schema, declare it there) before upgrading.
- `insertUser` keeps it, `updateUser` sets it from the patch in the same write
  as the rest of the patch, and a patch without it leaves it. Nothing removes
  it.
- **Absent when the record has none**, never `null`.

There is no capability to declare: a store that drops the field would accept
those links again, so the suite's `users.socialLinksSinceSlot` case runs on
every store and fails it.

#### A user's password and second factor

Both are one field of `UserRecord`, `null` when the user has none, and a
patch treats both alike: **absent keeps it, `null` removes it, a value
replaces it whole**.

```ts
interface UserRecord {
	// …id, type, schemaVersion, active, fields, logins…
	readonly password: { readonly hash: string; readonly updatedAt: Date } | null;
	readonly secondFactor: {
		readonly method: 'totp';
		readonly secret: string; // opaque: store it byte for byte
		readonly confirmedAt: Date | null; // null while enrolment waits for a first code
		readonly lastStep: number | null; // the time step of the last code accepted
		readonly recoveryCodes: readonly string[]; // opaque keyed hashes, in order; [] for none
	} | null;
	// …emailVerifiedAt, version, createdAt, updatedAt
}
```

`secret` is **opaque to a store**: the core seals it with a key the
application holds — AES-256-GCM, written `v1.<key id>.<iv>.<ciphertext>` —
before a store sees it, so a dump of the users cannot produce a code. Keep it
like a password hash — byte for byte, no parsing, no trimming. The core
rewrites it, sealed under another key, when the application
[rotates its keys](second-factor.md#rotating-the-keys). Store
the second factor whole: a method without a secret, or a `lastStep` or
recovery codes without a method, is a record the core never writes.

`recoveryCodes` holds the hashes of the codes a user can sign in with when
their phone is gone — **keyed hashes the core computed, never a code**, each
as opaque as `secret`. Keep the array **in order** and byte for byte; a patch
that names `secondFactor` replaces it whole, codes included, and
`secondFactor: null` removes them with the factor. `[]` is a factor with no
codes left, never an absence of factor. **Every adapter must round-trip it**:
a store that drops the field answers a record with no codes, and a user who
lost their phone is locked out. A row or document written before the field
existed should read as `[]` — nullable, or optional, rather than a migration
that rewrites every user.

```ts
import type { UserPatch } from '@softistx/janus';

const keep: UserPatch = { updatedAt: new Date() }; // secondFactor untouched
const remove: UserPatch = { updatedAt: new Date(), secondFactor: null };
```

An adapter that stored users before this field existed reads its absence as
`null`, never `undefined` (rule 2): a user with no second factor holds `null`.

#### A user's avatar

`UserRecord.avatar` is `{ id, updatedAt } | null` and follows the same patch
rule: absent keeps it, `null` removes it, a value replaces it whole. `id` is
opaque to a store — the application's key for the image — so keep it byte for
byte, and keep `updatedAt` to the millisecond. A user stored before the slot
existed reads as `null`, never `undefined`. `avatar.set` and `avatar.remove`
write it.

### `SessionStore` and `TokenStore`

```ts
interface SessionStore {
	insertSession(record: SessionRecord): Promise<void>;
	findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
	extendSession(id: SessionId, expiresAt: Date): Promise<SessionRecord | null>; // null once revoked
	reauthenticateSession(id: SessionId, at: Date, amr?: readonly string[]): Promise<SessionRecord | null>; // authenticatedAt, and amr when given; null once revoked
	revokeSession(id: SessionId, at: Date): Promise<boolean>;
	revokeUserSessions(
		userId: Id,
		at: Date,
		except?: SessionId,
		issuedBefore?: Date, // only sessions with createdAt < issuedBefore
	): Promise<number>;
	deleteUserSessions(userId: Id): Promise<number>;
	deleteExpiredSessions?(before: Date): Promise<number>; // optional: omit it if the database expires on its own
}

interface TokenStore {
	insertToken(record: TokenRecord): Promise<void>;
	consumeToken(tokenHash: string, kind: TokenKind, at: Date, userId?: Id): Promise<TokenRecord | null>; // userId: only that user's token matches
	countAttempt(tokenHash: string, kind: TokenKind): Promise<TokenRecord | null>;
	spendUserTokens(userId: Id, kind: TokenKind, at: Date, except?: string): Promise<number>; // the unspent ones, but except
	deleteUserTokens(userId: Id): Promise<number>;
	findToken?(tokenHash: string, kind: TokenKind): Promise<TokenRecord | null>; // optional: a read that writes nothing
	deleteExpiredTokens?(before: Date): Promise<number>; // optional: omit it if the database expires on its own
}
```

**Upgrading a store.** `issuedBefore` is a fourth, optional argument. A store
still on the three-argument signature compiles, and ends **every** session of
the user once `signOutEverywhere` passes a cut-off. Honour
`createdAt < issuedBefore` (strictly: a session created at the cut-off
stands), run `describeJanusStores` (`sessions.revokeUserIssuedBefore`), and
upgrade the adapters together with the core.

**Listing sessions.** `SessionRecord` has optional `device` and `lastUsedAt`,
`extendSession` takes an optional third argument `lastUsedAt`, and the
optional `listUserSessions(userId, now)` answers the user's sessions that are
not revoked and expire after `now`, served by an index on the user.
A store that does not implement it keeps working: `auth.sessions.list` and
`revoke` throw `UNSUPPORTED`. Run `describeJanusStores`
(`sessions.listUser`, `sessions.extendLastUsed`).

**Upgrading a store, again.** `userId` is a fourth, optional argument of
`consumeToken`. A store still on the three-argument signature compiles, and
spends a token whichever user a `verifyEmail.confirm(token, { user })` or `changeEmail.confirm(token, { user })` names.
Honour it: put `userId` in the condition beside the hash and the kind, run
`describeJanusStores` (`tokens.consumeBound`), and upgrade the adapters
together with the core. The core refuses what such a store answers
(`TOKEN_UNKNOWN`) and emits the `JANUS_TOKEN_STORE_IGNORES_USER_ID` warning
once, but the store has already spent the token.

`consumeToken` is the most important method on the port: it spends the token
and answers it **as it was before the call**, in **one conditional write**.
Twenty concurrent calls must produce exactly one answer with `spentAt: null`;
in MongoDB that is one `findOneAndUpdate` returning the document before the
update. A read followed by a write lets two requests redeem one reset token.

When `userId` is given it is part of that same write: a token of another user,
or `userId` being `''`, answers `null` and is **not spent**. A check made after
the spend would burn the rightful owner's link.

A token is its hash, never its secret, and what it is for:

```ts
type TokenKind = 'verifyEmail' | 'resetPassword' | 'secondFactor' | 'signInCode' | 'magicLink' | 'stepUp' | 'changeEmail' | 'socialFlow' | 'passkeyRegistration';

interface TokenRecord {
	readonly tokenHash: string;
	readonly kind: TokenKind;
	readonly userId: Id;
	readonly address: string; // '' for a secondFactor challenge: nothing was sent; the NEW address for changeEmail
	readonly amr?: readonly string[]; // a secondFactor challenge's first-factor methods; omit when none, a store may drop it
	readonly codeHash: string | null; // an e-mailed code, hashed — signInCode, or stepUp by e-mail; changeEmail: the address it replaces, keyed; else null
	readonly attempts: number; // 0 at insertion
	readonly expiresAt: Date;
	readonly spentAt: Date | null;
	readonly createdAt: Date;
}
```

A token redeemed for another kind is unknown: every method that takes a
`kind` matches on it. A `stepUp` token is a signed-in user's confirmation of
a sensitive action; kept apart from `signInCode`, a sign-in code never
confirms an action, nor an action's code signs anyone in. A `magicLink`
token is a sign-in link's, new in 0.15, kept apart from `signInCode` the same
way: a sign-in code's challenge is handed to whoever asked for it, and a
store that redeemed it as a link would sign them in with no code —
`tokens.magicLinkKind` holds that it does not. A `changeEmail` token is the
link sent to a user's new address; its `address` is that new address, not the
one the user holds, and its `codeHash` is the address it replaces, keyed by the
token's secret — a store keeps both byte for byte. It is kept apart from
`verifyEmail` the same way: redeemed as a verification it would mark the new
address verified without changing it, and `tokens.changeEmailKind` holds that
it is not. A store that lists the kinds — a `CHECK`, an enum in a validator —
lists `stepUp`, `magicLink`, `changeEmail`, `socialFlow` and
`passkeyRegistration` too — **before** the version that writes a new kind is
deployed — which `tokens.everyKind` proves. A `passkeyRegistration` token is
the challenge of one passkey registration in progress, kept apart so no other
token completes a registration. A `socialFlow` token (new in 0.38) is the state of
a social sign-in or link in progress: its `address` is `''` and its `codeHash`
the keyed hash binding the flow cookie, and `tokens.socialFlowKind` holds that
it is kept apart from a verification. A `secondFactor` token is the challenge `signIn`
answers — or the count of a user's attempts at `regenerateRecoveryCodes`,
a token of the same kind whose secret nobody is given, never redeemed and
only counted — and its `address` is `''`: a column or a validator that refuses an
empty string refuses every sign-in with a code. `codeHash` and `attempts` round-trip like every other
field. An adapter whose stored tokens predate them reads them as `null` and
`0`, as the three published adapters do, so no data migration is needed for
them.

Expiry is the core's decision: a read answers a stored session verbatim,
lapsed or revoked, and never a record it has changed. A store with its own
expiry — a TTL index, a Redis key TTL — may drop a lapsed session or token
before anyone asks: reads then answer `null`, and `deleteUserSessions` does
not count it. The conformance suite accepts both.

### `SessionStore.reauthenticateSession`

Raises `authenticatedAt` to `at` — the later of the stored stamp and `at`,
never lower — **only while the session is not revoked**, and, when `amr` is
given, **adds** its methods to `SessionRecord.amr` (an optional `string[]`, the
RFC 8176 methods proved; a set union that keeps what is held, in order, then the
new methods; `[]` for a session without one), in the same write. The merge is
atomic: two confirmations racing on one session must keep every method and the
highest stamp, so a store merges in the write itself and never reads, merges and
writes back. It answers the record as written, every other field as it was. It is
what a step-up calls once a signed-in user proved again who they are, so
that "signed in less than ten minutes ago" is one field of the session
`authenticate` already read. `null` for no session, or a revoked one: a
confirmation racing a revocation must never bring the session back, so the
condition is in the write — the same one `extendSession` has:

```ts
import type { SessionStore } from '@softistx/janus';

export const reauthenticateSession: SessionStore['reauthenticateSession'] = async (id, at, amr) => {
	const written = await sessions.findOneAndUpdate(
		{ _id: id, revokedAt: null },
		{
			$max: { authenticatedAt: at },
			...(amr === undefined ? {} : { $addToSet: { amr: { $each: [...amr] } } }),
		},
		{ returnDocument: 'after' },
	);
	return written === null ? null : toSession(written);
};
```

In SQL, `update … set authenticated_at = greatest(authenticated_at, $2) [, amr = <union with $3>] where id = $1 and revoked_at is
null returning *`; in Redis, one Lua script that checks `revokedAt` is empty
before its `HSET`s. The conformance cases `sessions.amr` (the round trip) and `sessions.reauthenticateMerge` (a later stamp and every method survive racing writes) check it. The expiry does not move, so neither does a TTL. It has
its own outage case, and `sessions.reauthenticateRace` races it against
`revokeSession`.

### `TokenStore.countAttempt`

Counts one attempt at a code against a token, and answers the token **as it
is after the call** — what bounds the attempts at a six-digit code:

| The stored token | Written | Answered |
| --- | --- | --- |
| unspent, of this `kind` | `attempts + 1` | the token, with the new count |
| spent, of this `kind` | nothing | the token as it is |
| another `kind`, or no token with this hash | nothing | `null` |

Like `consumeToken`, it is **one conditional write**, never a read followed by
a write: twenty concurrent calls answer the counts 1 to 20, each once. A count
two attempts both read is an attempt for free. Whether the count is past the
limit, and whether the code matches, is the core's decision after the call;
spending the token stays `consumeToken`'s.

A **lapsed** token is counted all the same, or answered `null` by a store that
has already dropped it (a TTL index, a Redis key TTL). Do not compare
`expiresAt` in the store: as for `consumeToken`, the core compares it after
the call.

A **spent** token is kept, and answered as spent, **until its `expiresAt`**.
Drop it sooner — on `consumeToken`, on `spendUserTokens` — and the next
`countAttempt` answers `null`: the core inserts a fresh token, and a count of
`regenerateRecoveryCodes`' attempts starts over. A TTL on `expiresAt`, as the
published adapters set, keeps it exactly as long as needed.

In MongoDB, one `findOneAndUpdate` answering the document after it, then a
plain read for the spent case:

```ts
import type { TokenStore } from '@softistx/janus';

// tokens: your collection; toToken: your document → TokenRecord
export const countAttempt: TokenStore['countAttempt'] = async (tokenHash, kind) => {
	const after = await tokens.findOneAndUpdate(
		{ _id: tokenHash, kind, spentAt: null },
		{ $inc: { attempts: 1 } },
		{ returnDocument: 'after' },
	);
	if (after !== null) return toToken(after);
	const spent = await tokens.findOne({ _id: tokenHash, kind }); // written nothing
	return spent === null ? null : toToken(spent);
};
```

In SQL, `update … set attempts = attempts + 1 where token_hash = $1 and kind =
$2 and spent_at is null returning *`, then the same plain read. In Redis, one
Lua script: `HINCRBY` only when `spentAt` is empty, then `HGETALL`. Wrap the
driver's error in `StoreFailure` as in [the six rules](#the-six-rules):
`countAttempt` has its own outage case.

### `TokenStore.spendUserTokens`

Spends every **unspent** token of one user and one `kind` at `at` — but the
one whose hash is `except`, when given — and answers how many it spent. The
core calls it right after issuing a sign-in code, with that code's hash as
`except`, so only the last code sent works — and so after issuing a sign-in
link (neither under `live: 'all'`, where the sign-in that goes through calls it
with no `except`), a step-up or a reset link; and after writing a password, for the user's
`resetPassword` links and `secondFactor` challenges. It also calls it for
`signInCode` and `magicLink` when a code or link confirmation ends an address's
sign-up tokens, and in `revokeEmailSignIns`: `userId` may then be the keyed
hash a sign-up token is held under rather than a
user's id, so match it as the text it is:

| The stored token | Written | Counted |
| --- | --- | --- |
| unspent, of this user and this `kind` | `spentAt: at` | yes |
| already spent | nothing — `spentAt` never changes once set | no |
| another `kind`, another user, or the one named by `except` | nothing | no |
| none at all | nothing | `0`, an absence — never a failure |

Each token is spent by a **conditional write**, as `consumeToken` spends one:
a token that a racing `consumeToken` spends at the same moment is counted by
exactly one of the two calls, never both. An expired token is spent all the
same, or not counted by a store that already dropped it.

In MongoDB, one `updateMany` through the `userId` index `deleteUserTokens`
already reads:

```ts
import type { TokenStore } from '@softistx/janus';

export const spendUserTokens: TokenStore['spendUserTokens'] = async (userId, kind, at, except) => {
	const result = await tokens.updateMany(
		{ userId, kind, spentAt: null, ...(except === undefined ? {} : { _id: { $ne: except } }) },
		{ $set: { spentAt: at } },
	);
	return result.modifiedCount;
};
```

In SQL, `update … set spent_at = $3 where user_id = $1 and kind = $2 and
spent_at is null returning token_hash`, with `and token_hash <> $4` added
only when `except` is given — bound to `NULL`, `<>` matches no row — answering the row count: PostgreSQL
re-checks `spent_at is null` on a row a racing redemption just committed. In
Redis, one Lua script over the user's set of tokens, `HSET spentAt` on each
of the right `kind` whose `spentAt` is empty, skipping the one named by
`except`. `spendUserTokens` has its own
outage case.

### `TokenStore.findToken` (optional)

What `secondFactor.passkeyOptions(challenge)` and `resetPassword.inspect(token)`
(and `confirm`'s `beforeConfirm`) ask for: **read a token as it
is, and write nothing**. No attempt is counted and nothing is spent, so a
challenge can be looked at without being used.

| The stored token | Answered |
| --- | --- |
| of this `kind`, unspent | as stored, `attempts` untouched |
| of this `kind`, spent or lapsed | as stored: the core tells which refusal it is owed (a store with its own expiry may already have dropped a lapsed one: `null`) |
| of another `kind`, or none | `null` |

```ts
// PostgreSQL through Drizzle
findToken: async (tokenHash, kind) => {
	const [row] = await db.select().from(tokens).where(and(eq(tokens.tokenHash, tokenHash), eq(tokens.kind, kind)));
	return row === undefined ? null : toToken(row);
},
```

Leave it out and `passkeyOptions` throws `UNSUPPORTED`; nothing else uses it.
`janus()` refuses a `findToken` that is there but not a function with a
`TypeError`. The suite's `tokens.findToken` case checks it and is skipped with
its reason for a store that leaves it out.

### `TokenStore.deleteExpiredTokens` (optional)

What `collectExpired()` asks for, beside `SessionStore.deleteExpiredSessions`:
**delete every token whose `expiresAt` is at or before `before`**, and answer
how many. Leave it out when your database expires records on its own (a TTL
index, a key TTL) — nothing breaks, the core compares `expiresAt` on every
redemption — and implement it when it does not, or the rows pile up.

| The stored token | Written |
| --- | --- |
| `expiresAt` at or before `before`, spent or not, of any kind and any user | deleted, and counted |
| `expiresAt` later than `before`, spent or not | **kept** |
| none at all | `0`, an absence — never a failure |

**Never delete a token whose `expiresAt` is later, spent or not**: a spent
token is kept, answered as spent, until it lapses, or a count would start
over. That includes the throttles' counts — ordinary `secondFactor` tokens
under a keyed-hash user id, which `deleteUserTokens` never reaches and this
method is the only thing to collect. The core calls it with `clock.now()`, no
margin: a link collected answers `TOKEN_UNKNOWN`.

```ts
import type { TokenStore } from '@softistx/janus';

// PostgreSQL through Drizzle — one statement, over an index on expires_at
deleteExpiredTokens: async (before) =>
	(await db.delete(tokens).where(lte(tokens.expiresAt, before)).returning({ tokenHash: tokens.tokenHash })).length,
```

`janus()` reads its presence once (`StoreCapabilities.collectExpiredTokens`),
and refuses a `deleteExpiredTokens` that is there but not a function with a
`TypeError`. The suite's `tokens.deleteExpired` and `outage.deleteExpiredTokens`
cases check it, and are skipped with their reason for a store that leaves it
out. A failure throws, as everywhere on the port.

### `RelationStore`

```ts
interface RelationStore {
	write(changes: { add?: readonly RelationTuple[]; remove?: readonly RelationTuple[] }): Promise<void>;
	has(tuple: RelationTuple): Promise<boolean>;
	findSubjectSets(object: Entity, relation: string): Promise<readonly SubjectSet[]>;
	findEntities(object: Entity, relation: string): Promise<readonly Entity[]>;
	findHolders?(request: HolderPageRequest): Promise<CursorPage<Entity>>;
	findObjects(page: ObjectPageRequest): Promise<CursorPage<string>>;
	deleteEntity(entity: Entity): Promise<number>;
}
```

One-hop questions about stored tuples, never a permission: the traversal is
the core's. `write` is **all or nothing**, removals first, and idempotent.
`findHolders` is **optional**: the page `access.holders()` reads, of the single
entities holding a relation on an object, ordered by type then id, after the
cursor `holderCursor` minted (`readHolderCursor` refuses any other), and whose
id contains `search` — a literal, ignoring case. A store without it is served by
the core from `findEntities`, in memory; an adapter over a database implements
it. `pageOfHolders` is the reference. The relation suite checks it when present.
`findObjects` is the reverse index `list()` walks, in ascending id order.
`deleteEntity` removes every tuple naming the entity as object, as subject,
and as the entity of a subject set.

### `SocialLinkStore` (the optional `socialLinks` slot)

New in 0.38. A slot of `JanusStores`, but **optional**: an adapter that does not
write it still compiles, and `assertStores` checks it only when it is there.
A `SocialLinkRecord` is `{ provider, accountId, userId, email, createdAt }`;
`(provider, accountId)` is the key, compared byte for byte (`Abc` and `abc` are
two accounts — a `collate "C"` column, a binary index). `insertSocialLink` is
one atomic insert-if-absent and **answers the record the store holds for the
pair**: its own when it wrote, the holder's when the pair was already linked
(then nothing is written; the core reads `userId` to learn it lost). Never a
read followed by a write: twenty concurrent inserts leave one record.
`findSocialLink` answers the record or `null`; `listUserSocialLinks` a list,
`[]` for none; the **optional** `countSocialLinks(provider)` answers how many
links go through one provider in the store's partition (`0` for none; what
`auth.social.countLinks` calls, and a store without it makes that call throw `UNSUPPORTED`);
`deleteSocialLink(userId, provider, accountId)` is conditional on
the owner and answers whether it deleted; `deleteUserSocialLinks` answers a
count, and is what deleting a user calls. The suite's `socialLinks` cases and
five outage cases run when the harness opens stores with the slot.
`createMemoryStores()` is the reference.

### `PasskeyStore` (the optional `passkeys` slot)

A slot of `JanusStores`, **optional** like `socialLinks`: an adapter that does
not write it still compiles, and `assertStores` checks it only when it is
there. A `PasskeyRecord` is `{ credentialId, userId, publicKey, counter,
transports, aaguid, backupEligible, backedUp, name, createdAt, lastUsedAt }`.
`credentialId` (base64url) is the key, compared byte for byte, and `publicKey`
(COSE, base64url) must round-trip byte for byte: a re-encoded key no longer
verifies a signature. `insertPasskey` is one atomic insert-if-absent and
**answers the record the store holds for the credential**: its own when it
wrote, the holder's otherwise (nothing is written then; the core reads `userId`
to learn it lost) — twenty concurrent inserts leave one record.
`findPasskey` answers the record or `null`; `listUserPasskeys` a list, `[]` for
none. `recordPasskeyUse(userId, credentialId, { counter, backedUp, lastUsedAt },
ifCounter)` is one **conditional** write: it sets the three fields and answers
the updated record only if the passkey belongs to `userId` and its stored
counter is still `ifCounter`, and answers `null` otherwise, so two concurrent
uses that read the same counter cannot both pass. `renamePasskey(userId,
credentialId, name)` and `deletePasskey(userId, credentialId)` are conditional
on the owner and answer `true` or `false`. `deleteUserPasskeys` answers a
count, and is what deleting a user calls. The suite's twelve `passkeys` cases
and seven outage cases run when the harness opens stores with the slot.
`createMemoryStores()` is the reference.

### `ApiKeyStore` (optional)

A port of its own, not a slot of `JanusStores`: an adapter that does not
implement it breaks nothing. `insertApiKey` is idempotent by id; `findApiKey`
answers a record verbatim or `null`; `listUserApiKeys(userId, { first, after })`
pages in id order (creation order); `touchApiKey(id, at, staleBefore)` is a conditional write
that answers whether it wrote (one winner among concurrent calls, never on a
revoked key); `revokeApiKey` keeps the first `revokedAt`;
`revokeUserApiKeys` and `deleteUserApiKeys` answer counts; `deleteExpiredApiKeys`
is optional. Two optional capabilities are pairs (their argument types are
`ApiKeyBound` and `ApiKeyExpiringRequest`): `bound` —
`listBoundApiKeys(bound, { first, after })` (any user's keys with that
`{ type, id }`, in id order) and `revokeBoundApiKeys(userId, bound, at)` (a
count), and a store with it keeps `scopes` and `bound` on the record verbatim,
absent when unset — and `expiryNotice` — `listExpiringApiKeys({ now, before,
first, after })` (not revoked, `now < expiresAt <= before`, no
`expiryNotifiedAt`) and `markApiKeyExpiryNotified(id, at)`, a conditional
write that answers `true` only for the call that set it, so of concurrent calls
exactly one wins. Half a pair is refused. A third, single-method capability
rides on `bound`: `userBound`, `listUserBoundApiKeys(userId, bound | null,
{ first, after })` — one user's keys bound to `bound` (same `type` and `id`),
or unbound for `null`, every state, in id order — which makes
`apiKeys.list(user, { bound })` one read. A store without it still serves
that call: the core reads `listUserApiKeys` 100 at a time and filters. A store
with it must have `bound`, else `assertApiKeyStore` refuses it. A fourth, single-method capability, `update`, is `updateApiKey(id, patch)` with a `patch` of `name`, `scopes`, `details`, `expiresAt`, `expiryNotifiedAt` and `replacedBy`: it writes the given fields of a key that is not revoked and answers the record, or `null` for a missing or revoked key and for a key that already has a `replacedBy` (it is written once, so that of two concurrent rotations exactly one wins, and an edit cannot land on a replaced key); a refused patch writes nothing. `apiKeys.updateOwned` and `rotateOwned` need it. The types follow the split:
`ApiKeyStoreBase` holds the required methods, `ApiKeyBoundMethods`,
`ApiKeyUserBoundMethods`, `ApiKeyExpiryNoticeMethods` and `ApiKeyUpdateMethods` each capability, and
`ApiKeyStore` is the base with all of them optional. An adapter that has a
capability names its type too, so half of it fails to compile:

```ts
import type {
  ApiKeyBoundMethods,
  ApiKeyStore,
  ApiKeyUserBoundMethods,
} from '@softistx/janus';

class MyApiKeys
  implements ApiKeyStore, ApiKeyBoundMethods, ApiKeyUserBoundMethods
{
  // … the required methods, then listBoundApiKeys, revokeBoundApiKeys
  // and listUserBoundApiKeys
}
```

`assertApiKeyStore(store, where)` checks the shape at run time,
answers the capabilities it found (an `ApiKeyStoreCapabilities`,
`{ collectExpired, bound, userBound, expiryNotice, update }`), and
`createMemoryApiKeys()` is the reference store. Its suite is
`describeApiKeyStores`, with `referenceApiKeyHarness()` as the example.

### `InvitationStore` (optional)

A port of its own, not a slot of `JanusStores`: an adapter that does not
implement it breaks nothing. It keeps **one pending invitation per scope and
address**, as a constraint (a partial unique index), never a read then a write:
`insertInvitation` answers `false` when another pending one holds the place
(atomically: of concurrent inserts for one scope and address exactly one answers
`true`, held by the conformance case `invitations.insert.one-pending.concurrent`;
and is idempotent by id); `findInvitation` and `findInvitationByCodeHash`
answer a record verbatim, lapsed or not, or `null` (the `codeHash` is kept verbatim and unique: `sha256` hex for an issued invitation, `import:` and 64 hex digits for one imported with `importHistory`); `listScopeInvitations`
pages one scope in id order (newest first for `order: 'desc'`, with `after`
then meaning smaller ids), and optionally only the records of one `role` or
`ref`; `findPendingInvitation(scope, email)` is optional (without it the core
pages through the scope's pending invitations, one read per hundred, to find an
address) and answers the pending invitation of that exact address in that scope,
lapsed or not, or `null`: an index on `(scope, email)` where `status = 'pending'`
serves it, and the one-pending-per-address constraint already is that index;
`countScopeInvitations(scope, { status, role, ref, lapsed })` is optional (the
core pages through `listScopeInvitations` without it) and counts the matches;
the record's `ref` is stored as given and indexed with the scope (an adapter
that predates it reads `null`); the record's `type`, the user type the
invitation is for, is stored as given, `null` included, and **an adapter that
drops it breaks an instance with several invitation types** (`issue` reads the
record back once and throws a `TypeError` if `type` did not come back); a
record with no `type` reads as the first type listed in `invitations.type`;
`countPendingInvitations(scope, now)` counts the
ones not lapsed; `updateInvitation(id, ifVersion, patch)` is the conditional
write that makes a claim (of concurrent claims exactly one wins; the others get
`StoreConflict('version')`, and a patch that would make a second one pending
gets `StoreConflict('pending')`); `deleteScopeInvitations(scope)` answers a
count; `deleteExpiredInvitations` is optional. A failure is a `StoreFailure`
with `slot: 'invitations'`. `assertInvitationStore(store, where)` checks the shape and
`createMemoryInvitations()` is the reference store. Its suite is
`describeInvitationStores`, from `@softistx/janus/conformance`, with
`referenceInvitationHarness()` as the example. The flows that use
it are in the [invitations guide](invitations.md).

A custom `InvitationStore` must honour `role`, `ref` and `order` in
`listScopeInvitations` and in `countScopeInvitations` (when it implements it):
an adapter that ignores a filter lists or counts invitations the caller did not
ask for. The conformance cases `invitations.list-filters` and
`invitations.count` check it. `invitations.find-pending` checks
`findPendingInvitation` (skipped when absent).

It must also honour the `lapsed` field of the page request and of the filter, an
`InvitationLapsedFilter` (`{ mode: 'exclude' | 'only', now }`) or `null`/absent
for none, in both: lapsed means stored `pending` with
`expiresAt <= now`, so `'exclude'` drops those and keeps every other record,
and `'only'` keeps only those. A store that ignores it lists and counts
lapsed invitations the caller asked to leave out. The conformance cases
`invitations.list.lapsed` and `invitations.count.lapsed` check it.

## The six rules

Written on the port's types, and checked by the suites:

1. **An absence is `null`. A failure throws.** A method that can find nothing
   answers `null`, `false`, `0` or an empty page; everything else throws,
   preferably `StoreFailure` with the driver's error as `cause`. Never write
   `try { … } catch { return null }` in an implementation.
2. **`null`, not `undefined`.** A function that forgot to `return` produces
   `undefined`; `null` has to be written on purpose.
3. **Uniqueness is a constraint** — a unique index, never a read followed by a
   write.
4. **Bytes round-trip.** No normalising, trimming or retyping. The core
   normalises logins before a store sees them, and never hands a store —
   identity or relation — `\u0000` or a lone surrogate; every other
   character comes back as written.
5. **Every method is atomic on its own.** The core opens no transaction; an
   adapter may open one inside a method. And **a read sees every write that
   completed before it** — never a secondary or a read replica: a sign-in
   re-reads the user to see a password written while it ran, and a new
   sign-in code spends the ones issued before it (by default). No suite can check this
   one; a `readPreference: 'secondaryPreferred'` breaks it silently.
6. **Schema management is not on the port.** Expose your own `sync`; the core
   never calls it.

```ts
import { type Id, StoreFailure, type UserRecord, type UserStore } from '@softistx/janus';

export const findUser: UserStore['findUser'] = async (id: Id) => {
	let found: UserRecord | undefined;
	try {
		found = await db.users.findOne({ _id: id });
	} catch (cause) {
		throw new StoreFailure('users.findUser: the store could not answer', {
			slot: 'users',
			operation: 'findUser',
			cause,
		});
	}
	return found ?? null; // an absence, written on purpose
};
```

An adapter **defines no error class**. It throws `@softistx/janus`'s own
`StoreFailure`, `StoreConflict` and `NotFoundError`, and declares
`@softistx/janus` as a **peer dependency**, never a dependency, so there is one
copy of each class and `instanceof` holds in the application. A cursor it
cannot read is `invalidCursor(where, cursor)`. Records, patches and page
requests are exported as types: `UserRecord`, `UserPatch`, `UserPageRequest`,
`AvatarRecord`, `PasswordRecord`, `SecondFactorRecord`, `SessionRecord`, `TokenRecord`, `TokenKind`, `Json`,
`JsonObject`, and `ObjectPageRequest`, `RelationChanges` from
`@softistx/janus/permissions`.

`createMemoryStores()` and `createMemoryRelations()` are the reference
implementations: read them when a rule is unclear. `janus()` runs
`assertStores` on what it is given, and a partially implemented store is a
compile error naming the missing method.

## The conformance suites

| Suite | Cases | Harness opens |
| --- | --- | --- |
| `describeJanusStores({ name, harness, runner?, faults?, skip? })` | 110: users, sessions, tokens, the optional `socialLinks` and `passkeys` slots, and one outage per method whose honest answer can be "nothing" — thirty of them | `{ stores, faults?, close? }` |
| `describeRelationStores({ name, harness, runner?, faults?, skip? })` | 16: the relation store, ids of edge characters, and one outage per method | `{ store, faults?, close? }` |
| `describeApiKeyStores({ name, harness, runner?, faults?, skip? })` | the optional `ApiKeyStore`: insert, list, the conditional touch, revoke, delete, and one outage per method; the `bound`, `userBound`, `expiryNotice` and `update` cases are skipped, with their reason, for a store without that capability | `{ store, faults?, close? }` |
| `describeInvitationStores({ name, harness, runner?, faults?, skip? })` | the optional `InvitationStore`: insert and the pending constraint, find by id and by code hash, list, count, the conditional update, delete, and one outage per method | `{ store, faults?, close? }` |

`harness.open()` is called **once per case** and must answer fresh, empty
stores: a case that leaks into the next is the hardest failure to debug.
`close()` runs after the case, pass or fail.

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `name` | string | — | The suite's title |
| `harness` | `ConformanceHarness` / `RelationHarness` | — | Opens fresh stores per case |
| `runner` | `{ describe, it }` | `globalThis` | **Required under `bun test`**: Bun does not put `describe` and `it` on `globalThis`. jest, and vitest with `globals: true`, are found without it |
| `faults` | boolean | — | Declare `false` up front and the report says so in the suite's title |
| `skip` | `{ [caseId]: reason }` | `{}` | Skips a case, reported with the reason — never silent |

The suites import no test framework and no assertion library.

The second factor, the avatar, attempts and a user's tokens spent have their own cases — skip one by its id
while you work on it, never to ship:

| Case | Checks |
| --- | --- |
| `users.secondFactorSlot` | round-trip, recovery codes in order and `[]` as a factor with no codes, never as `null`; a patch not naming it keeps it; one naming it replaces the codes whole; `null` removes it, codes included, and a factor written after has none |
| `users.avatarSlot` | round-trip, the id verbatim and the date to the millisecond; a patch not naming it keeps it; one naming it replaces it whole; `null` removes it |
| `tokens.countAttempt` | two calls answer `attempts` 1 then 2, `codeHash` as written; `consumeToken` answers the count |
| `tokens.countAttemptConcurrency` | twenty concurrent calls answer 1 to 20, each once |
| `tokens.countAttemptRace` | attempts racing one redemption: the counts answered unspent are 1 to the final count, and every answer after the spend carries that final count |
| `tokens.amr` | a second-factor challenge's optional `amr` read back as written, and absent when none was given |
| `tokens.challenge` | a second-factor challenge, whose `address` is `''`, kept, counted and spent like any token |
| `tokens.countAttemptSpent` | a spent token answered unchanged; another kind and an unknown hash answer `null` and count nothing |
| `outage.countAttempt` | a store that cannot answer rejects, never `null` |
| `tokens.spendUserTokens` | spends the unspent tokens of one user and kind at `at`, keeping their attempts, and counts them; a spent token keeps its `spentAt`; another kind and another user are untouched; `0` for none |
| `tokens.spendUserTokensExcept` | spares the token named by `except`, and spends the user's others of that kind |
| `tokens.spendUserTokensRace` | racing one `consumeToken`, ten times over: exactly one of the two spends the token |
| `outage.spendUserTokens` | a store that cannot answer rejects, never `0` |

### `faults`: prove the outage invariant

`faults` is optional, and **its absence is reported, never passed over**:
without it the outage cases are skipped with the reason *"faults not provided:
the outage invariant is not proven for this adapter"*.

```ts
import type { StoreFaults } from '@softistx/janus/conformance';

const faults: StoreFaults = {
	async fail(slot, method) {
		await database.failNext(method); // make the DATABASE fail this call
	},
};
```

Make the database fail the way it really fails — for MongoDB, the
`failCommand` fail point with code 91 (`ShutdownInProgress`). A wrapper that
throws in front of your adapter proves the wrapper, not the adapter's
translation of a driver error. Fail **only the method named**: the write
outage cases read the store back afterwards, to prove a rejected write changed
nothing.

The relation suite's `faults` is `{ fail(method) }`, with no slot:

```ts
import { describeRelationStores } from '@softistx/janus/conformance';

describeRelationStores({
	name: 'my adapter',
	runner: { describe, it },
	harness: {
		async open() {
			const database = await freshDatabase();
			return {
				store: myRelations(database),
				faults: { fail: (method) => database.failNext(method) },
				close: () => database.drop(),
			};
		},
	},
});
```

### Skipping a case, and declaring no faults

```ts
describeJanusStores({
	name: 'my adapter',
	runner: { describe, it },
	faults: false,
	skip: { 'users.omission': 'not yet: tracked in the issue tracker' },
	harness: {
		async open() {
			const database = await freshDatabase();
			return { stores: myStores(database), close: () => database.drop() };
		},
	},
});
```

A skipped case still appears in the run, with its reason in its name. A case
that cannot run on the stores it was given — an outage case with no `faults`,
`sessions.deleteExpired` on a store without `deleteExpiredSessions`,
`tokens.deleteExpired` on one without `deleteExpiredTokens`, a `findUsers`
case on a store without `findUsers` — passes, and emits a
`JANUS_CONFORMANCE_SKIPPED` warning with the reason. A case's `needs` says what
it cannot run without — one `CaseNeed` or a list: `outage.findUsers` needs
`['faults', 'findUsers']`, and is skipped for whichever is missing, `faults`
named first.
The API key cases do the same with `ApiKeyNeed` (`'faults'`, `'bound'`,
`'userBound'`, `'expiryNotice'`, `'update'`): `outage.listBoundApiKeys` needs `['faults', 'bound']`, and
a store without the `bound` capability skips the `apiKeys.bound.*` cases.

### Without a test runner

The cases are data, and `runCase` runs one against a harness:

```ts
import { allCases, referenceHarness, runCase } from '@softistx/janus/conformance';

for (const conformanceCase of allCases) {
	const outcome = await runCase(conformanceCase, referenceHarness());
	console.log(conformanceCase.id, 'skipped' in outcome ? `skipped: ${outcome.skipped}` : 'passed');
}
```

| Export | What it is |
| --- | --- |
| `allCases`, `userStoreCases`, `sessionStoreCases`, `tokenStoreCases`, `outageCases` | The identity stores' cases, as `ConformanceCase` objects with a stable `id` |
| `runCase(case, harness)` | Runs one; throws on failure, answers `{ passed: true }` or `{ skipped }` |
| `SKIP_REASONS` | The reasons the suite gives itself |
| `allRelationCases`, `relationStoreCases`, `relationOutageCases`, `runRelationCase` | The same for the relation store |
| `referenceHarness()`, `referenceRelationHarness()` | The suites against the reference stores: the examples to copy |

Types: `ConformanceHarness`, `OpenedStores`, `StoreFaults`, `ConformanceCase`,
`CaseContext`, `ConformanceRunner`, `PortMethod`, and `RelationHarness`,
`OpenedRelations`, `RelationFaults`, `RelationCase`, `RelationContext`,
`RelationMethod`.

## See also

- [Errors](errors.md) — `StoreFailure`, `StoreConflict` and the rule behind them
- [Vocabulary](vocabulary.md) — ids, cursors and `invalidCursor`
- `@softistx/janus-mongo` — an adapter that passes both suites against a real mongod, outages included
- `@softistx/janus-drizzle` — both suites on PostgreSQL 17, PostgreSQL 15 and PGlite
- `@softistx/janus-redis` — the sessions and one-time tokens cases on Redis 7.4, Redis 7.0 and Valkey 7.2
