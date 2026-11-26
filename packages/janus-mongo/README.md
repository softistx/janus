# @softistx/janus-mongo

The MongoDB adapter for [`@softistx/janus`](https://github.com/softistx/janus/tree/develop/packages/janus): its identity stores —
users, sessions and one-time tokens — the relation store of
`@softistx/janus/permissions`, and the opt-in API key store, over one database, on
[`@softistx/mongo`](https://github.com/softistx/nxgt-data/blob/develop/packages/mongo/README.md).

It passes both `@softistx/janus/conformance` suites against a real mongod, outages
included. `createMongoAdapter(db)` gives both sides under the names `janus()`
takes them, so one spread wires them; each is also usable alone, as in
`@softistx/janus`: `createMongoStores` for identities, `createMongoRelations` for
permissions.

```ts
import { janus, scryptHasher } from '@softistx/janus';
import { permissions } from '@softistx/janus/permissions';
import { createMongoAdapter, syncMongoAdapter } from '@softistx/janus-mongo';

await syncMongoAdapter(db); // a deployment step: creates the collections and indexes (API keys: syncMongoApiKeys, apart)

const mongo = createMongoAdapter(db); // { store, relations }

export const auth = janus({
  user: User,
  password: { login: 'email' },
  hasher: scryptHasher(),
  ...mongo, // deleting a user deletes their tuples too
});

export const access = permissions({ model, store: mongo.relations });
```

## Install

Public on npmjs:

```sh
bun add @softistx/janus-mongo @softistx/janus @softistx/mongo mongodb zod
bun add -d typescript
```

Every peer is required: `@softistx/janus`, `@softistx/mongo` (`>=0.27.0 <1`), `mongodb`
(7), `zod` (4.6.5 or later, which `@softistx/mongo` defines collections with) and `typescript`
(6 or 7). `@softistx/janus` is a **peer**, never a dependency: this package defines no
error class and throws the peer's own, so `instanceof StoreFailure` holds in
your code. Like it, this package expects `"moduleResolution": "bundler"`: the
declarations import without extensions, so `nodenext` is not supported.

The `@softistx/mongo` floor is tested, not claimed: the package's specs and its
typecheck run on `@softistx/mongo` 0.27.0 as well, in the Floors job, on every CI
run.

## API

| Export | What it is |
| --- | --- |
| `createMongoAdapter(db)` | `{ store, relations }`: both of the below, keyed as `janus()` takes them, so `janus({ …, ...mongo })` wires both. Connects to nothing. |
| `syncMongoAdapter(db, options?)` | `syncMongoStores` and `syncMongoRelations` in one step: the six collections. It does not create `apiKeys` nor `invitations`. `syncAll(db)` of `@softistx/mongo` creates **eight** (`users`, `sessions`, `tokens`, `socialLinks`, `passkeys`, `relations`, `apiKeys` and `invitations`), since importing the package registers all eight definitions. |
| `MongoAdapter` | The type of what `createMongoAdapter` answers. |
| `createMongoStores(db)` | The `{ users, sessions, tokens, socialLinks, passkeys }` that `janus()` takes as `store` (`passkeys` is always present and typed as `PasskeyStore`, so it passes to a configuration that needs passkeys without a cast; `socialLinks` stays optional; both stay unused unless you configure them). Connects to nothing. Implements the optional `users.findUsers`, so `auth.<type>.findMany(ids)` is one `$in` query, and keeps `phoneVerifiedAt` (`users.phoneProof: true`), so a user type with a `phone` wires over it: run `syncMongoStores` before deploying 0.34 with one. |
| `syncMongoStores(db, options?)` | Creates the five collections, their validators and indexes, and answers what it changed. Needs `dbAdmin`; run it when you deploy, never per request. |
| `createMongoStores(db, { partition })` | One user pool among several in a database: users, sessions, tokens, social links and passkeys of a partition live in `partitioned*` collections whose keys and indexes (login, credential id, token hash) are scoped by it, so the same e-mail is two users in two partitions. A `partition` that is not a non-empty string is a `TypeError`. Without it the default collections are used, unchanged ([guide](docs/guide/partitions.md)). |
| `syncMongoStoresPartitioned(db, options?)` | `syncMongoStores` for the partitioned layout: the five `partitioned*` collections, every non-TTL index leading with `partition`. Not created by `syncAll(db)`: run it as a deployment step. |
| `users`, `sessions`, `tokens`, `socialLinks`, `passkeys` | The `@softistx/mongo` definitions. Defining them registers them, so `syncAll(db)` syncs them with your own collections. |
| `janusCollections` | The five definitions, in sync order. |
| `createMongoRelations(db)` | The `RelationStore` that `permissions()` takes as `store`, and `janus()` as `relations`. Connects to nothing. |
| `syncMongoRelations(db, options?)` | Creates the `relations` collection and its indexes. A separate step: an application that uses identities alone keeps no tuples. |
| `relations` | Its `@softistx/mongo` definition. |
| `createMongoApiKeys(db)` | The `ApiKeyStore` of `@softistx/janus`' opt-in API key port, with its optional `bound`, `userBound`, `expiryNotice` and `update` capabilities (key updates and rotation through `updateApiKey`; scoped and bound keys, expiry notices, service keys with no user and no expiry; run `syncMongoApiKeys(db)` before deploying, see Traps). Opt-in, so it is not part of `createMongoAdapter`. Connects to nothing. |
| `syncMongoApiKeys(db, options?)` | Creates the `apiKeys` collection and its indexes. A separate step, like `syncMongoRelations`: `syncMongoAdapter` does not run it. |
| `apiKeys` | Its `@softistx/mongo` definition. Importing the package registers it, so `syncAll(db)` creates it. |
| `createMongoInvitations(db, options?)` | The `InvitationStore` of `janus({ invitations })` (with `ref`, `type`, `revokedBy` and `resentBy`, the `role`/`ref` filters, newest-first paging, `countScopeInvitations`, `findPendingInvitation` (served by the existing `pendingUnique` index, no re-sync needed) and a `null` `invitedBy` for an invitation the system issued: re-run `syncMongoInvitations` before deploying), the opt-in invitations port of `@softistx/janus` ([guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/invitations.md)). Opt-in, so it is not part of `createMongoAdapter`. Connects to nothing. **The collection's validator is strict: run `syncMongoInvitations(db)` (or `syncAll(db)`) before deploying 0.21** (it knows `type`, `revokedBy`, `resentBy` and a `null` `invitedBy`; see the upgrade note below). `options.collection` names the collection (default `'invitations'`), for an application that already has one of that name: pass the same name to `syncMongoInvitations`. A name that is not a non-empty string is a `TypeError`. |
| `syncMongoInvitations(db, options?)` | Creates the invitations collection and its indexes. A separate step, like `syncMongoApiKeys`: `syncMongoAdapter` does not run it. Takes `collection` (default `'invitations'`) beside the sync options: **the same name as `createMongoInvitations`**, so the validator and the indexes land on the collection the store writes to. `expiry` configures the `expiry` TTL index: `graceDays` (integer 0 or more, default 30), `keepAccepted`, `keepRevoked` and `keepLapsed` (each default `false`, independent). A wrong shape is a `TypeError`, before any I/O. |
| `invitations` | Its `@softistx/mongo` definition. Importing the package registers it, so `syncAll(db)` creates it. |
| `partitionedUsers`, `partitionedSessions`, `partitionedTokens`, `partitionedSocialLinks`, `partitionedPasskeys`, `partitionedInvitations`, `janusPartitionedCollections` | The partitioned definitions (and the five identity ones in sync order). Not registered with `@softistx/mongo`, so `syncAll(db)` does not create them. Types: `MongoStoresOptions`, `MongoInvitationsOptions`, `PartitionOption`. |
| `createMongoInvitations(db, { partition })`, `syncMongoInvitationsPartitioned(db, options?)` | The invitations of one partition, in `partitionedInvitations` (or `options.collection`) with `codeHash` and the pending-address indexes unique per partition. Same `expiry` options as `syncMongoInvitations` ([guide](docs/guide/partitions.md)). |
| `purgeMongoStoresPartition(db, { partition })`, `purgeMongoInvitationsPartition(db, { partition, collection? })` | **Destructive, not undoable.** Delete every user, session, token, social link and passkey of one partition (answer `{ users, sessions, tokens, socialLinks, passkeys }`), or every invitation of it (answer `{ invitations }`), the count deleted per collection. Idempotent (zeros the second time), never touch the default collections nor another partition, and throw a `TypeError` for a missing or empty `partition`. Pass the same `collection` as the invitations store ([guide](docs/guide/partitions.md#purging-a-partition)). |

## What the database holds

The port's records, with the id under `_id` and nothing else renamed or
encoded. A document read in a shell reads like the record in the code.

| Collection | Indexes |
| --- | --- |
| `users` | `loginUnique` on `{ type, logins }`, unique — a login is unique **per user type**, and the index that answers an e-mail prefix (`list({ emailPrefix })`, `count`) as an anchored range · `typeId` on `{ type, _id }` for listing · `typeNameKey` on `{ type, nameKey }`, which answers a display-name prefix (`list({ namePrefix })`, `count`) as an anchored range; run `syncMongoStores` after upgrading to 0.29 · after upgrading to 0.30, run it before deploying: `sessions` and `tokens` gain `amr` |
| `sessions` | `tokenHashUnique` · `userId` · `expiry`, a TTL index |
| `tokens` | `_id` is the token's hash · `userId` · `expiry`, a TTL index |
| `socialLinks` | `_id` is generated, the key is the pair: `providerAccount` on `{ provider, accountId }`, unique — **an external account is linked once, and case counts** (binary comparison) · `userId`, for listing and deleting a user's links |
| `relations` | `_id` **is the tuple**, `{ object: { type, id }, relation, subject: { type, id, relation? } }` — unique by construction · `objectRelation` for one hop forwards · `subjectObjects` for `findObjects`, which it serves with no in-memory sort (measured: 11 keys examined for a page of 10) |
| `passkeys` | `_id` is generated, the key is `credentialIdUnique` on `{ credentialId }`, unique — **a credential is registered once, and case counts**; `publicKey` is stored verbatim · `userId`, for listing and deleting a user's passkeys |
| `invitations` | `_id` is the invitation's id · `codeHashUnique` on `{ codeHash }`, unique: an invitation is found by the `sha256` of its code · `pendingUnique`, a **partial** unique index on `{ scope, email }` where `status` is `pending`: one pending invitation per scope and address, a constraint and not a read before a write · `scopeStatus`, `scope` and `scopeRef` (on `{ scope, ref, _id }`, for the invitations of one `ref`), for listing and counting a scope's invitations · `expiry`, a TTL index that drops an invitation 30 days **after** `expiresAt` |
| `apiKeys` | `_id` is the key's id · `userId` on `{ userId, _id }`, for listing a user's keys · `bound` on `{ 'bound.type', 'bound.id', _id }`, partial, for one object's keys (`scopes`, `bound` and `expiryNotifiedAt` are stored when set) · `expiry`, a TTL index that drops a key 30 days **after** `expiresAt` (the grace keeps a lapsed key listable as "expired") |

No secret is stored: sessions and tokens hold `sha256` of the secret,
passwords a self-describing hash, and a user's `secondFactor.secret` a TOTP
secret `@softistx/janus` has already sealed with your application's key —
`v1.<key id>.…` — which the store keeps byte for byte. Its
`secondFactor.recoveryCodes` are keyed hashes of the recovery codes, never a
code, kept in order; a factor without the field reads as having none.

`countAttempt` counts an attempt at a code in one `findOneAndUpdate` with
`$inc`, so twenty concurrent attempts answer twenty distinct counts.
`spendUserTokens` is one `updateMany` on `{ userId, kind, spentAt: null }` —
and `_id: { $ne: except }` when `except` is given —
through the index `deleteUserTokens` already reads: each token it spends is
matched and written in one step, so a racing redemption and it never both
spend the same one.

## Invitations

```ts
import { createMongoInvitations, syncMongoInvitations } from '@softistx/janus-mongo';

await syncMongoInvitations(db); // a deployment step, before the code that uses invitations

const auth = janus({
	// …
	invitations: { store: createMongoInvitations(db), create, onAccepted },
});
```

`createMongoInvitations(db)` is the `InvitationStore` of the opt-in invitations
port. It connects to nothing and is not part of `createMongoAdapter`. A failure
is a `StoreFailure` with `slot: 'invitations'`. `deleteExpiredInvitations` is
not implemented (a TTL index drops old documents). **Run `syncMongoInvitations`
(or `syncAll(db)`) before the first invitation**: the partial unique index is
what keeps one pending invitation per scope and address when two are issued at
once. The store honours the `lapsed` filter of `list` and `count` (a `$nor`
on `status: 'pending'` and `expiresAt <= now`, served by the `scopeStatus`
index; no new index).

By default the TTL index drops every invitation 30 days after `expiresAt`,
accepted ones included. To keep accepted invitations as a history of who joined
and when, and to shorten the grace for the others:

```ts
await syncMongoInvitations(db, { expiry: { graceDays: 7, keepAccepted: true } });
```

To keep revoked invitations and lapsed pending ones too, which history imported with
`auth.invitations.importHistory` needs (its records are long past `expiresAt`), add
`keepRevoked` and `keepLapsed`, each on its own or together:
`expiry: { keepAccepted: true, keepRevoked: true, keepLapsed: true }` keeps every
status and drops nothing. `keepLapsed` keeps status `pending`; the index sees only
the stored status, so a native pending invitation that lapsed is kept too. **Upgrading to 0.22: run
`syncMongoInvitations` with the new options** (the sync drops and recreates the `expiry` index), before the import. See
[Keeping history](docs/guide/sync.md#keeping-history).

`keepAccepted` gives the index a partial filter listing every status but
`accepted` (MongoDB's partial filters take no `$ne`). The list comes from the
schema's statuses, so a status added later is dropped like the others, never
kept by accident. Accepted invitations then stay for good: delete them yourself
if you must.

**Trap: changing `expiry` on a live collection.** MongoDB cannot alter a TTL
index's partial filter in place, so the next `syncMongoInvitations` with a
different `graceDays`, `keepAccepted`, `keepRevoked` or `keepLapsed` drops and recreates the `expiry` index:
a short window without it, and a rebuild that scans the collection. Dropping
the filter (back to `keepAccepted: false`) makes the monitor drop every
accepted invitation already past its grace at once.

**Trap: `syncAll(db)` undoes `expiry`.** It syncs the registered default
definition (30 days, every status), so a deployment that sets `expiry` and also
runs `syncAll` over that collection sees the index recreated back to the
default, and loses the accepted invitations past their grace. Do not run
`syncAll` over it, or run `syncMongoInvitations` last.

To keep Janus's invitations apart from a collection of your own named
`invitations`, name theirs, **the same in both calls**:

```ts
await syncMongoInvitations(db, { collection: 'orgInvitations' });
const store = createMongoInvitations(db, { collection: 'orgInvitations' });
```

A named collection is not registered with `@softistx/mongo`, so `syncAll(db)`
does not create it: run `syncMongoInvitations` for it.

## Traps

- **Keep Janus in its own database.** Importing `@softistx/janus-mongo`
  registers an `invitations` collection (and the others) in
  `@softistx/mongo`'s registry, keyed by name, the last definition winning. On
  a database shared with an application that has its own `invitations`
  collection, `syncAll(db)` would apply Janus's validator and TTL index to it.
  Give Janus its own database: `client.db('janus')`. Naming the invitations
  collection (`collection` above) protects only the `createMongoInvitations` /
  `syncMongoInvitations` path: importing the package still registers the
  default `invitations` definition, so `syncAll(db)` would still apply Janus's
  validator and TTL index to an application's own `invitations`. A database
  that runs `syncAll` needs its own database for Janus, or must not use
  `syncAll` for it.
- **Give both calls the same collection name.**
  `createMongoInvitations(db, { collection: 'a' })` with
  `syncMongoInvitations(db)` compiles, and leaves `a` without its validator and
  indexes (the sync went to `invitations`). Pass the same `collection` to both.
- **Read from the primary.** `@softistx/janus` counts on a read seeing every
  write that completed before it: a sign-in re-reads the user to catch a
  password written while it ran. A `db` whose client reads from secondaries
  (`readPreference: 'secondaryPreferred'`) misses that write, and the
  sign-in goes through. Hand the adapter a `db` that reads from the primary —
  the driver's default:

  ```ts
  import { MongoClient } from 'mongodb';

  const client = new MongoClient(url); // readPreference 'primary' by default
  const adapter = createMongoAdapter(client.db('app'));
  ```
- **Upgrading to 0.3: run the sync before deploying.** No document is
  rewritten — a user without `secondFactor` reads as having none, a token
  without `codeHash` and `attempts` as `null` and `0` — but the validators the
  previous sync wrote refuse the new fields. Until `syncMongoAdapter(db)` has
  run, every sign-up and every one-time token fails with `STORE_FAILED`,
  caused by `Document failed validation`.
  [Upgrading](docs/guide/sync.md#upgrading-sync-before-you-deploy) has the steps.
- **Upgrading to 0.5: run the sync before deploying, again.** No document is
  rewritten — a second factor without `recoveryCodes` reads as having none —
  but the validator the previous sync wrote refuses the new field. Until
  `syncMongoAdapter(db)` has run, every write of a second factor — `enroll`,
  `activate`, a confirmed code — fails with `STORE_FAILED`, caused by
  `Document failed validation`. And finish the rollout before users hold
  recovery codes: an instance still on 0.4 writes a factor back without
  them when it accepts a code.
- **Upgrading to 0.6: run the sync before deploying, once more.** The
  token kind `stepUp` is new, and the `kind` enum the previous sync wrote
  refuses it: until `syncMongoAdapter(db)` has run, every step-up request
  fails with `STORE_FAILED`, caused by `Document failed validation`. No
  document is rewritten.
- **Upgrading to 0.7: the sync again, for the same reason.** The token kind
  `magicLink` — `@softistx/janus` 0.15's sign-in link — is new: until the sync
  has run, every `magicLink.request` fails with `STORE_FAILED`, caused by
  `Document failed validation`. No document is rewritten.
- **Upgrading to 0.9: the sync again, for the same reason.** The token kind
  `changeEmail` — `@softistx/janus` 0.23's link to a new address — is new: until
  the sync has run, the first write of such a token fails with
  `STORE_FAILED`, caused by `Document failed validation`. No document is
  rewritten.
- **Upgrading to 0.10: run the sync before deploying.** The `avatar` slot —
  `@softistx/janus` 0.29's — is new, and the strict validator the previous sync
  wrote refuses it: until `syncMongoAdapter(db)` has run, only a write that sets
  an avatar fails, with `STORE_FAILED`, caused by `Document failed validation`.
  Sign-up and every other write pass, and no document is rewritten.
  [The sync guide](docs/guide/sync.md) has the detail.
- **Upgrading to the `update` capability (key updates and rotation): run
  `syncMongoApiKeys(db)` before deploying.** The store now updates keys in
  place and records `replacedBy` on a rotated key; the validator the previous
  sync wrote refuses a document carrying `replacedBy`. Until it runs, only the
  write that sets `replacedBy` (the rotation) fails with `STORE_FAILED`, caused
  by `Document failed validation`; other updates and every existing key work.
  No document is rewritten.
- **Upgrading to 0.32 (service keys): run `syncMongoApiKeys(db)` before
  deploying.** A service key stores a `null` `userId`, a `null` `expiresAt` and
  `details`; the validator the previous sync wrote refuses them. Until it
  runs, `apiKeys.createService` fails with `STORE_FAILED`, caused by
  `Document failed validation`; user keys still work. The sync also updates
  the indexes. No document is rewritten.
- **Upgrading to 0.27: run `syncMongoApiKeys(db)` before deploying.** API
  keys may carry `scopes`, `bound` and `expiryNotifiedAt`; the validator the
  previous sync wrote refuses them. Until it runs, `apiKeys.create` with
  `scopes` or `bound` and `markExpiryNotified` fail with `STORE_FAILED`,
  caused by `Document failed validation`; keys without them still work. The
  sync also creates the partial `bound` index. No document is rewritten.
- **Upgrading to 0.21: run the sync before deploying.** From 0.21,
  invitations carry `revokedBy`, `resentBy` and `type` (the user type an
  invitation is for), and `invitedBy` may be `null` (an invitation the system
  issued); the validator the previous sync wrote refuses them. Run `syncMongoInvitations(db)` (or `syncAll(db)`)
  before deploying: until then, invitation writes fail with `STORE_FAILED`,
  caused by `Document failed validation`. No document is rewritten (older
  ones read all three as `null`, and a `type` of `null` reads as the first
  invitation type listed).
- **Upgrading to 0.15: run the sync before deploying.** The token kind
  `socialFlow` — `@softistx/janus` 0.38's state of a social sign-in in progress
  — is new, and the `socialLinks` collection with its unique `providerAccount`
  index must exist: until `syncMongoAdapter(db)` has run, the first write of a
  `socialFlow` token fails with `STORE_FAILED`, caused by `Document failed
  validation`, and a link could be created **without the unique index** (MongoDB
  creates a collection on its first write). `connectKit` refuses to start on a
  database that is not synced. No document is rewritten.
- **Upgrading to 0.17: run the sync before deploying.** The
  token kind `passkeyRegistration` is new, and the `passkeys` collection with
  its unique `credentialIdUnique` index must exist: until `syncMongoAdapter(db)`
  has run, the first write of such a token fails with `STORE_FAILED`, and a
  passkey could be created **without the unique index**. A `credentialId` is
  compared byte for byte (`Abc` and `abc` are two credentials) and `publicKey`
  is stored verbatim. No document is rewritten.
- **The TTL indexes are storage hygiene, not the expiry.** MongoDB's TTL monitor
  runs every sixty seconds, so a lapsed session can stay readable for up to a
  minute. The core compares `expiresAt` on every read, and that is what expires
  it.
- **`auth.collectExpired()` answers `UNSUPPORTED`** with this adapter. The TTL
  indexes already drop lapsed sessions and tokens, so `deleteExpiredSessions`
  and `deleteExpiredTokens` are deliberately not implemented.
- **No sync function is called for you** — `syncMongoAdapter`, or
  `syncMongoStores` for identities alone. The core never manages a schema.
  Without it there is no unique index, and nothing stops two concurrent sign-ups
  with one login.
- **A duplicate key on an index other than the login index is a
  `StoreFailure`, not `LOGIN_TAKEN`.** Such a duplicate is an adapter bug, and
  reporting it as a taken login would tell somebody their e-mail is in use when
  it is not.
- **A relation write of more than one tuple is a transaction**, and MongoDB runs
  transactions on a replica set only. `grant` and `revoke` write one tuple and
  run anywhere; on a standalone mongod a multi-tuple write fails with
  `STORE_FAILED`. The transaction is not retried: the driver's `withTransaction`
  would retry an outage for two minutes before answering, and a write is
  idempotent, so retry it yourself.
- **`findObjects` orders ids as MongoDB does, by UTF-8 bytes.** `list()` sorts
  what it gathers itself, so its pages do not depend on it; a caller of the
  store directly sees bytes order, which differs from JavaScript's `<` only past
  U+FFFF.

## Documentation

- [Guides](docs/README.md) — wiring the stores, syncing the collections, partitioning the pools
- [Troubleshooting](docs/troubleshooting.md) — by the error message you see
- [Roadmap](docs/roadmap.md) — what is next, and what is not planned

## Type safety, counted

Eighteen plausible mistakes are refused by the compiler, each with a
`@ts-expect-error` case in `test/types/adapter.ts`:
- a connection string instead of a database;
- `@softistx/mongo`'s connection instead of its `db`, to `createMongoAdapter`;
- the driver's `MongoClient` instead of one of its databases;
- `@softistx/mongo`'s connection instead of its `db`, to `syncMongoAdapter`;
- the same, to `syncMongoRelations`;
- the promise `connectMongo` answers, not awaited;
- a sync option in the wrong case: `dryrun` for `dryRun`;
- the whole adapter as `janus()`'s `store`, instead of spreading it;
- the relation store as `janus()`'s `store`;
- the whole adapter as `permissions()`'s `store`, instead of `mongo.relations`;
- the identity stores as `permissions()`'s `store`;
- the invitations collection's name instead of the options object;
- the invitations option in the plural: `collections` for `collection`;
- the invitations grace as a bare number instead of the `expiry` object;
- the invitations grace under a wrong name: `graceSeconds` for `graceDays`;
- a `keepLapsed` that is a string, not a boolean;
- a stores purge without its `partition`;
- an invitations purge with a `collection` and no `partition`.

## Licence

MIT
