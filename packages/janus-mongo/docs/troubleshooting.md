# Troubleshooting `@softistx/janus-mongo`

Installing `@softistx/janus*` fails with a 401 or 404? See
[the install entry](https://github.com/softistx/janus/blob/develop/packages/janus/docs/troubleshooting.md#installing-softistx-packages).

Each entry is headed by the text you see: a compiler error, a message, or an
error `code`. Search this page for the words of your message.

This adapter **defines no error class**. Every error it throws is one of
`@softistx/janus`'s — `StoreFailure`, `StoreConflict`, `NotFoundError` — so the
codes, and what each one deserves as an answer, are those of the core. The
errors the core raises itself (`CREDENTIALS_INVALID`, `TOKEN_EXPIRED`,
`PERMISSION_DEPTH`, …) are in
[`@softistx/janus`'s troubleshooting](https://github.com/softistx/janus/blob/develop/packages/janus/docs/troubleshooting.md).

How the driver's errors become the port's:

| What MongoDB answers | What you get |
| --- | --- |
| A duplicate key on the login index | `LOGIN_TAKEN`, carrying `login` and `userType` |
| A duplicate key on `_id` | Nothing: the insert was a retry, and what is stored is answered |
| A duplicate key on any other index | `STORE_FAILED` |
| A `$jsonSchema` validation failure (code 121) | `STORE_FAILED` |
| Anything else | `STORE_FAILED`, with the driver's error as `cause` |

## Index

**Install and types**
- [`TS2834: Relative import paths need explicit file extensions …`](#ts2834-relative-import-paths-need-explicit-file-extensions-in-ecmascript-imports-when---moduleresolution-is-node16-or-nodenext)
- [`error instanceof StoreFailure` is `false` for an outage](#error-instanceof-storefailure-is-false-for-an-outage)

**Setup**
- [Two sign-ups with the same login both succeed](#two-sign-ups-with-the-same-login-both-succeed)
- [`STORE_FAILED` — `relations.write: the store could not answer` on a standalone mongod](#store_failed--relationswrite-the-store-could-not-answer-on-a-standalone-mongod)
- [`STORE_FAILED` with `Document failed validation` as its cause](#store_failed-with-document-failed-validation-as-its-cause)
- [`createMongoInvitations: collection is a non-empty string`](#createmongoinvitations-collection-is-a-non-empty-string-the-name-of-the-invitations-collection)
- [`syncMongoInvitations: expiry.graceDays is an integer of 0 or more`](#syncmonginvitations-expirygracedays-is-an-integer-of-0-or-more-the-days-an-invitation-stays-after-it-lapsed)
- [`createMongoStores: partition must be a non-empty string`](#createmongostores-partition-must-be-a-non-empty-string)
- [`purgeMongoStoresPartition: partition must be a non-empty string`](#purgemongostorespartition-partition-must-be-a-non-empty-string)
- [`purgeMongoStoresPartition: pass the Db your app opened with @softistx/mongo (got undefined)`](#purgemongostorespartition-pass-the-db-your-app-opened-with-softistxmongo-got-undefined)
- [`purgeMongoStoresPartition: pass { partition }`](#purgemongostorespartition-pass--partition-)
- [A partitioned store deployed without `syncMongoStoresPartitioned`: the same e-mail twice in one partition](#a-partitioned-store-deployed-without-syncmongostorespartitioned-the-same-e-mail-twice-in-one-partition)
- [Users exist in `users` but a partitioned store finds none](#users-exist-in-users-but-a-partitioned-store-finds-none)

**Runtime**
- [`STORE_FAILED` — `<slot>.<operation>: the store could not answer`](#store_failed--slotoperation-the-store-could-not-answer)
- [`LOGIN_TAKEN` — `<operation>: the login is taken by another <type>`](#login_taken--operation-the-login-is-taken-by-another-type)
- [`STORE_FAILED` — `<slot>.<operation>: a duplicate key on <fields>, which this adapter never writes on purpose`](#store_failed--slotoperation-a-duplicate-key-on-fields-which-this-adapter-never-writes-on-purpose)
- [`janus({ apiKeys })` deployed without `syncMongoApiKeys`: keys work, but are never purged and listing scans](#janus-apikeys-deployed-without-syncmongoapikeys-keys-work-but-are-never-purged-and-listing-scans)
- [`STORE_FAILED` — `Document failed validation` on the first scoped or bound `apiKeys.create`, or `markExpiryNotified`](#store_failed--document-failed-validation-on-the-first-scoped-or-bound-apikeyscreate-or-markexpirynotified)
- [`janus({ invitations })` deployed without `syncMongoInvitations`: two pending invitations for one address, and listing scans](#janus-invitations-deployed-without-syncmonginvitations-two-pending-invitations-for-one-address-and-listing-scans)
- [`NOT_FOUND` / `VERSION_CONFLICT` — `updateUser: …`](#not_found--version_conflict--updateuser-)
- [`UNSUPPORTED` — `collectExpired: store.sessions does not implement deleteExpiredSessions, nor store.tokens deleteExpiredTokens …`](#unsupported--collectexpired-storesessions-does-not-implement-deleteexpiredsessions-nor-storetokens-deleteexpiredtokens--)
- [Lapsed sessions and tokens are still in the collection](#lapsed-sessions-and-tokens-are-still-in-the-collection)
- [`findObjects` answers ids in a different order than JavaScript sorts them](#findobjects-answers-ids-in-a-different-order-than-javascript-sorts-them)

---

## Install and types

### `TS2834: Relative import paths need explicit file extensions in ECMAScript imports when '--moduleResolution' is 'node16' or 'nodenext'.`

With `skipLibCheck: true`, the same cause shows up instead as
`TS2305: Module '"@softistx/janus-mongo"' has no exported member '<name>'.`

**When:** `tsc` on your project, reported inside the package's `dist/*.d.ts`.
**Why:** the declarations of this package and of `@softistx/janus` import their siblings without an extension, the way a bundler resolves them. `moduleResolution: "nodenext"` (or `"node16"`) is **not supported**.
**Fix:**

```jsonc
// tsconfig.json
{
  "compilerOptions": {
    "module": "preserve",          // or "esnext"
    "moduleResolution": "bundler"
  }
}
```

Do not patch the declarations to add `.js` extensions: that support is out of
scope, and a patched copy breaks on the next install.

### `error instanceof StoreFailure` is `false` for an outage

**When:** at run time, testing an error from this adapter against the class you imported from `@softistx/janus`.
**Why:** two copies of `@softistx/janus` are installed. This adapter throws the `StoreFailure` of the copy *it* resolves; if that is not yours, `instanceof` fails, and an outage — or a taken login — is handled as an unknown error.
**Fix:** `@softistx/janus` is a **required peer** of this package: install it once, in your application, at a version the peer range accepts.

```sh
bun add @softistx/janus-mongo @softistx/janus @softistx/mongo mongodb zod
bun pm ls --all | grep @softistx/janus   # one @softistx/janus, not two
```

---

## Setup

### Two sign-ups with the same login both succeed

**When:** concurrent `signUp` or `create` calls with one login — or any second sign-up — after deploying to a new database.
**Why:** `syncMongoStores(db)` was never run, so the `loginUnique` index does not exist. The core never reads first to decide uniqueness; only the index refuses a duplicate, and it is what produces `LOGIN_TAKEN`. The core never manages a schema, so nothing creates the index for you.
**Fix:** run the sync as a deployment step, with a user that has the `dbAdmin` role — never per request:

```ts
import { syncMongoAdapter } from '@softistx/janus-mongo';

await syncMongoAdapter(db); // users, sessions, tokens, socialLinks, passkeys and relations: validators and indexes
// identities alone: syncMongoStores(db)
```

An application that deploys with `@softistx/mongo`'s `syncAll(db)` already syncs
the collections of the stores, relations and API keys, since defining them registers them.

### `STORE_FAILED` — `relations.write: the store could not answer` on a standalone mongod

`error.cause` is the driver's
`This MongoDB deployment does not support retryable writes. Please add retryWrites=false to your connection string.`

**When:** a relation-store `write` of more than one tuple — `store.write({ add: [a, b] })`, or an add and a remove together — against a standalone `mongod`. `grant` and `revoke` write one tuple and are not affected.
**Why:** a write of several tuples runs in a transaction, and MongoDB runs transactions on a replica set only. Adding `retryWrites=false`, as the driver suggests, does not help: the transaction is still refused.
**Fix:** run a replica set. For local development and tests, a single-node replica set is enough:

```sh
mongod --replSet rs0 --dbpath ./data
mongosh --eval 'rs.initiate()'
```

```ts
// In tests, with mongodb-memory-server
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
```

The transaction is not retried by the adapter — the driver's `withTransaction`
would retry an outage for two minutes before answering. A relation write is
idempotent, so retry it yourself.

### `STORE_FAILED` with `Document failed validation` as its cause

**When:** a write — `insertUser`, `updateUser`, `insertSession`, … — rejected by the collection's `$jsonSchema` validator (MongoDB error code 121).
**Why:** the core validates every record before it reaches the store, so a validator refusing one means the collection and the adapter disagree: the collection's validator was set by another version of this adapter, or a collection of the same name (`users`, `sessions`, `tokens`, `socialLinks`, `passkeys`, `relations`, `apiKeys`) already belonged to your application, with its own validator. It is never the caller's fault, and never a 400.
**Fix:** after upgrading this package, run `syncMongoStores(db)` again — upgrading to 0.30 is this case too, whose `amr` on sessions and tokens the previous validator refuses; upgrading to 0.3 is exactly this case: the validator the previous sync wrote refuses `secondFactor`, `codeHash` and `attempts` until it runs; so is upgrading to 0.5, whose `secondFactor.recoveryCodes` it refuses on every write of a second factor, upgrading to 0.6, whose token kind `stepUp` it refuses on every step-up request, upgrading to 0.7, whose token kind `magicLink` it refuses on every `magicLink.request`, upgrading to 0.9, whose token kind `changeEmail` it refuses on the first write of one, and upgrading to 0.10, whose `avatar` it refuses on a write that sets one (`avatar.set`, and `avatar.remove`, which writes `avatar: null`) and on no other, and upgrading to 0.15, whose token kind `socialFlow` it refuses on the first write of one, and upgrading to 0.17, whose token kind `passkeyRegistration` it refuses on the first write of one (see below), and upgrading to 0.21, whose `revokedBy`, `resentBy` and `type` it refuses on every invitation write (see below), and whose `invitedBy: null (an invitation the system issued, `invitations.issue({ …, invitedBy: null })`) it refuses on that insert alone, as `invitedBy` was a string, and upgrading to 0.19, whose `ref` the strict validator (`additionalProperties: false`) refuses on every invitation insert, `ref` or not, until `syncMongoInvitations(db)` (or `syncAll(db)`) runs again, and upgrading to 0.29, whose `nameKey` it refuses on every user written with a name (a sign-up, a `create`, an `update` of the fields) until it runs again, and upgrading to 0.27, whose `scopes`, `bound` and `expiryNotifiedAt` the strict `apiKeys` validator refuses until `syncMongoApiKeys(db)` runs again (see below), and upgrading to the version that adds `replacedBy` to API keys, which the same validator refuses on the first `rotateOwned` until `syncMongoApiKeys(db)` runs. See [sync before you deploy](guide/sync.md#upgrading-sync-before-you-deploy). If your application already has a `users` collection, the adapter is sharing its database: give it one of its own, `janus`:

```ts
const auth = janus({ ..., store: createMongoStores(client.db('janus')) });
```

---

### `createMongoInvitations: collection is a non-empty string, the name of the invitations collection`

**When:** `createMongoInvitations(db, { collection })` or `syncMongoInvitations(db, { collection })` (the message then starts with `syncMongoInvitations`) at wiring time, before any I/O.
**Why:** `collection` was empty or not a string, for example an unset environment variable.
**Fix:** pass a name, the same to both calls, or leave the option out for `invitations`:

```ts
const name = process.env.INVITATIONS_COLLECTION ?? 'orgInvitations';
await syncMongoInvitations(db, { collection: name });
const store = createMongoInvitations(db, { collection: name });
```

### `syncMongoInvitations: expiry.graceDays is an integer of 0 or more, the days an invitation stays after it lapsed`

Also `syncMongoInvitations: expiry is an object, { graceDays?, keepAccepted?, keepRevoked?, keepLapsed? }`, `syncMongoInvitations: expiry.keepAccepted is a boolean, whether accepted invitations are kept`, `syncMongoInvitations: expiry.keepRevoked is a boolean, whether revoked invitations are kept` and `syncMongoInvitations: expiry.keepLapsed is a boolean, whether lapsed pending invitations are kept`.

**When:** `syncMongoInvitations(db, { expiry })` at wiring time, before any I/O.
**Why:** `expiry` was not an object, `graceDays` was negative, fractional, `NaN` or not a number (for example an unparsed environment variable string), or `keepAccepted`, `keepRevoked` or `keepLapsed` was not a boolean.
**Fix:** pass numbers and booleans, parsed:

```ts
await syncMongoInvitations(db, {
	expiry: { graceDays: Number(process.env.INVITATION_GRACE_DAYS ?? 30), keepAccepted: true },
});
```

A valid change on a live collection makes the sync drop and recreate the `expiry` index (MongoDB cannot alter its partial filter in place): a short window without it. Reverting to `keepAccepted: false` purges the accepted invitations past their grace at once. `syncAll(db)` also resets `expiry` to the default: see the "`syncAll(db)` undoes `expiry`" trap in the README's Invitations section.

### `createMongoStores: partition must be a non-empty string`

**When:** `createMongoStores(db, { partition })` or `createMongoInvitations(db, { partition })` (`createMongoInvitations: partition must be a non-empty string`; `options must be an object` for a non-object) with `''`, a number, `null` or `undefined`.
**Why:** the key is present, so the partitioned layout is asked for, but a partition is a name. An `undefined` from an unset variable is the usual cause, and silently falling back to the shared pool would mix issuers.
**Fix:** pass the issuer's name, or leave `partition` out for the default layout:

```ts
createMongoStores(db, issuer ? { partition: issuer } : {});
```

### `purgeMongoStoresPartition: partition must be a non-empty string`

**When:** `purgeMongoStoresPartition(db, { partition })` or `purgeMongoInvitationsPartition(db, { partition })` with a `partition` that is missing, empty or not a string (the message names the function that threw).

**Why:** a purge is destructive and cannot be undone, so it deletes nothing unless it knows exactly which partition to empty: there is no "purge everything", and the default collections are never purged.

**Fix:**

```ts
await purgeMongoStoresPartition(db, { partition: tenant.issuer }); // a non-empty string
```

### `purgeMongoStoresPartition: pass the Db your app opened with @softistx/mongo (got undefined)`

**When:** `purgeMongoStoresPartition(db, { partition })` or `purgeMongoInvitationsPartition(db, { partition })` with a first argument that is `undefined` or `null` (the message ends in `got undefined`, `got null` or the type of any other non-Db, e.g. `got string`, never its value, and names the function that threw): a `db` read before the client connected, or a JS caller.

**Why:** a purge takes the `Db` your app opened, the one its stores were built on; without one there is nothing to delete from, and it is refused with a `TypeError` before any I/O.

**Fix:**

```ts
const db = client.db('app'); // a Db from a connected client
await purgeMongoStoresPartition(db, { partition: tenant.issuer });
await purgeMongoInvitationsPartition(db, { partition: tenant.issuer });
```

### `purgeMongoStoresPartition: pass { partition }`

**When:** the options are missing or not an object: `purgeMongoStoresPartition(db)`, or the `Db` left out so the options land in its place, `purgeMongoStoresPartition({ partition: 'issuer-a' })` (`purgeMongoInvitationsPartition: pass { partition }` for the invitations purge).

**Why:** a purge is destructive and cannot be undone, so it never falls back to a default: with no options there is no partition to empty, and there is no "purge everything".

**Fix:** pass the `Db` first and name the partition:

```ts
await purgeMongoStoresPartition(db, { partition: tenant.issuer });
```

### A partitioned store deployed without `syncMongoStoresPartitioned`: the same e-mail twice in one partition

**When:** two sign-ups with one e-mail in one partition both succeed, or listing is slow.
**Why:** the `partitioned*` collections and their `{ partition, type, logins }` unique index are created by `syncMongoStoresPartitioned(db)`, which `syncAll(db)` and `syncMongoStores(db)` do not run (those create the default collections).
**Fix:** run it as a deployment step, with `dbAdmin`: `await syncMongoStoresPartitioned(db)`, and `syncMongoInvitationsPartitioned(db)` for invitations.

### Users exist in `users` but a partitioned store finds none

**When:** after adding `{ partition }`, every sign-in answers "no such user".
**Why:** the partitioned stores read `partitionedUsers`, not `users`; existing documents are not migrated.
**Fix:** copy them in a one-off script through the partitioned store (`users.insertUser(record)` for each), or keep the unpartitioned store for the existing pool. See the [partitions guide](guide/partitions.md).

## Runtime

### `STORE_FAILED` — `<slot>.<operation>: the store could not answer`

`StoreFailure`, for example `users.findUserByLogin: the store could not answer`, with `slot`, `operation` and the driver's error as `cause`.

**When:** any call that reaches MongoDB while it cannot answer: the server is unreachable, server selection timed out, MongoDB refused the connection's user and password, a primary stepped down.
**Why:** a store that cannot answer throws — it never answers `null`. The driver's message stays out of the error's message, because it can hold the connection string, and a connection string holds a password.
**Fix:** answer **503** and log `cause`; never map it to 401, 404, `null` or `false`.

```ts
import { JanusError } from '@softistx/janus';

if (error instanceof JanusError && error.code === 'STORE_FAILED') {
  logger.error({ slot: error.slot, operation: error.operation, cause: error.cause });
  return new Response('Try again shortly', { status: 503 });
}
```

### `LOGIN_TAKEN` — `<operation>: the login is taken by another <type>`

`StoreConflict` with `on: 'login'`, for example `insertUser: the login is taken by another patient`. It carries `login` and `userType`. The login is not in the message, which never carries a value: an e-mail in a log line is personal data. Read it from `error.login`.

**When:** `signUp`, `create`, or an `update` that changes the login, when another user **of the same type** already holds it. The message names the port method (`insertUser`, `updateUser`), not your call.
**Why:** the `loginUnique` index on `{ type, logins }` refused the write. The same e-mail may hold one user per user type.
**Fix:** answer 409.

### `STORE_FAILED` — `<slot>.<operation>: a duplicate key on <fields>, which this adapter never writes on purpose`

**When:** a write refused by a unique index that is not the login index — typically one you added to `users`, `sessions`, `apiKeys` or `invitations` yourself (the slot in the message is then `users`, `sessions`, `tokens`, `apiKeys` or `invitations`, for example `apiKeys.insertApiKey` or `invitations.insertInvitation`).
**Why:** this adapter only ever collides on the login index and on `_id`. A duplicate anywhere else is reported as a failure, not as `LOGIN_TAKEN`: that would tell somebody their e-mail is in use when it is not.
**Fix:** drop the extra unique index (`db.users.getIndexes()` lists them), or make it non-unique. Uniqueness of your own fields belongs in your own collection.

### `janus({ apiKeys })` deployed without `syncMongoApiKeys`: keys work, but are never purged and listing scans

**When:** the application wires `janus({ apiKeys: { store: createMongoApiKeys(db), … } })`, and `syncMongoApiKeys(db)` (or `syncAll(db)`) was never run on that database.
**Why:** nothing fails, which is the trap. MongoDB creates the `apiKeys` collection on the first insert, without the `$jsonSchema` validator and without the `{ userId, _id }`, `bound` and `expiry` indexes. Listing a user's keys, or one object's keys, then scans the collection, and lapsed keys are never dropped by the TTL index. `syncMongoAdapter` does not create it either: API keys are a separate, opt-in step.
**Fix:** run the sync as a deployment step, before the code that configures keys; it is safe on a collection that already holds keys:

```ts
import { syncMongoApiKeys } from '@softistx/janus-mongo';

await syncMongoApiKeys(db); // or syncAll(db) from @softistx/mongo
```

### `janus({ invitations })` deployed without `syncMongoInvitations`: two pending invitations for one address, and listing scans

**When:** the application wires `janus({ invitations: { store: createMongoInvitations(db), … } })`, and `syncMongoInvitations(db)` (or `syncAll(db)`) was never run on that database.
**Why:** nothing fails, which is the trap. MongoDB creates the `invitations` collection on the first insert, without the `$jsonSchema` validator and without the unique `codeHash` and the partial unique `{ scope, email }` and `{ scope, ref, _id }` (`scopeRef`) indexes. Two invitations issued at once for one address can then both stay pending, listing a scope scans the collection, and lapsed invitations are never dropped. `syncMongoAdapter` does not create it either: invitations are a separate, opt-in step.
**Fix:** run the sync as a deployment step, before the code that configures invitations, **with the same `collection` as `createMongoInvitations`** (a store named `a` with a sync of the default name compiles and leaves `a` without validator and indexes); it is safe on a collection that already holds invitations (it fails on a duplicate pending pair, if the missing index let two in: revoke one first):

```ts
import { syncMongoInvitations } from '@softistx/janus-mongo';

await syncMongoInvitations(db); // or syncAll(db) from @softistx/mongo
```

### `STORE_FAILED` — `Document failed validation` on the first scoped or bound `apiKeys.create`, or `markExpiryNotified`

**When:** after upgrading to 0.27, on the first `apiKeys.create` with `scopes` or a `bound` object, or the first `apiKeys.markExpiryNotified`. Keys created without them still work.
**Why:** the `apiKeys` collection's validator is strict, and the one the previous sync wrote does not hold `scopes`, `bound` or `expiryNotifiedAt`. The `bound` index is missing too, so `listBound` scans.
**Fix:** run the sync as a deployment step, before deploying 0.27; it widens the validator and creates the index, and rewrites no document:

```ts
import { syncMongoApiKeys } from '@softistx/janus-mongo';

await syncMongoApiKeys(db);
```

### `STORE_FAILED` — `Document failed validation` on the first `passkeyRegistration` token

**When:** after upgrading to 0.17, on the first write of a token of kind `passkeyRegistration` (a passkey registration starting). Every other flow still works.
**Why:** the `tokens` collection's validator lists the token kinds, and the one the previous sync wrote does not hold `passkeyRegistration`. Separately, a `passkeys` collection that MongoDB created on a first write lacks the unique `credentialIdUnique` index.
**Fix:** run the sync as a deployment step, before the code that enables passkeys; it widens the enum and creates the collection and its indexes, and rewrites no document:

```ts
await syncMongoAdapter(db);
```

### `STORE_FAILED` — `Document failed validation` on the first invitation `revoke` or `resend`

**When:** after upgrading to 0.21, on the first invitation write — `issue` first, since an insert writes `revokedBy` and `resentBy` as `null` and `type` as given, then `revoke` and `resend`. Reads and the users' flows still work.
**Why:** `invitations` documents now carry `revokedBy`, `resentBy` and `type`, and the strict validator (`additionalProperties: false`) the previous sync wrote refuses them.
**Fix:** run the sync as a deployment step, before the new code; it rewrites no document, and older invitations read all three fields as `null`:

```ts
await syncMongoInvitations(db); // or syncAll(db)
```

### `NOT_FOUND` / `VERSION_CONFLICT` — `updateUser: …`

`updateUser: no user has this id`, and `updateUser: expected version <n>, found <m>`.

**When:** calling `createMongoStores(db).users.updateUser(...)` directly. Through `janus()`, the same refusals carry the name of your call instead (`update: …`).
**Why:** the write matched nothing, and the adapter reads again to tell an unknown id from a version that moved. On a conflict nothing was written.
**Fix:** for a conflict, read the user again and retry; see `VERSION_CONFLICT` in the core's troubleshooting.

### `UNSUPPORTED` — `collectExpired: store.sessions does not implement deleteExpiredSessions, nor store.tokens deleteExpiredTokens — …`

**When:** `auth.collectExpired()`.
**Why:** deliberate. The `expiry` TTL indexes already delete lapsed sessions and tokens, so this adapter implements neither `deleteExpiredSessions` nor `deleteExpiredTokens`.
**Fix:** do not schedule `collectExpired` with this adapter. Nothing is lost: expiry never depended on it.

### Lapsed sessions and tokens are still in the collection

**When:** looking at `sessions` or `tokens` in a shell shortly after `expiresAt`.
**Why:** MongoDB's TTL monitor runs every sixty seconds, so a document can outlive its `expiresAt` by up to a minute, or more on a loaded server. The TTL index is storage hygiene, not the expiry mechanism.
**Fix:** none needed. The core compares `expiresAt` on every read, so `authenticate` answers a lapsed session as anonymous and refuses a lapsed token (`TOKEN_EXPIRED`, or `TOKEN_UNKNOWN` once the document is gone).

### `findObjects` answers ids in a different order than JavaScript sorts them

**When:** calling the relation store's `findObjects` directly, with ids holding characters past U+FFFF (emoji, some CJK).
**Why:** MongoDB orders strings by UTF-8 bytes; JavaScript's `<` compares UTF-16 code units. The two agree everywhere else.
**Fix:** none through `access.list()`: it sorts what it gathers itself, so its pages do not depend on the store's order. A direct caller that needs JavaScript's order sorts the page.
