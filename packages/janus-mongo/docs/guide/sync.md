# Collections and indexes

This page is for creating what the adapter needs in the database — the
collections, their validators and their indexes — as a deployment step, and
for knowing what ends up stored. Wiring the stores into `janus()` and
`permissions()` is on [the wiring page](wiring.md).

```ts
import { syncMongoAdapter } from '@softistx/janus-mongo';
import { MongoClient } from 'mongodb';

const client = await MongoClient.connect(process.env.MONGO_URL ?? 'mongodb://localhost:27017');
const db = client.db('janus');

await syncMongoAdapter(db); // users, sessions, tokens, socialLinks, passkeys and relations

await client.close();
```

An application that only authenticates runs `syncMongoStores(db)` instead,
and creates no `relations` collection.

**The core never manages a schema, and no sync function is called for you.**
Without `syncMongoStores` there is no unique index on logins, and nothing stops
two concurrent sign-ups with one e-mail.

## `syncMongoAdapter`, `syncMongoStores`, `syncMongoRelations`, `syncMongoApiKeys` and `syncMongoInvitations`

```ts
function syncMongoAdapter(db: Db, options?: SyncOptions): Promise<SyncReport[]>; // the two below, in one
function syncMongoStores(db: Db, options?: SyncOptions): Promise<SyncReport[]>;
function syncMongoRelations(db: Db, options?: SyncOptions): Promise<SyncReport[]>;
function syncMongoApiKeys(db: Db, options?: SyncOptions): Promise<SyncReport[]>; // the apiKeys collection only
function syncMongoInvitations(db: Db, options?: SyncOptions): Promise<SyncReport[]>; // the invitations collection only
```

Each creates its collections when they are missing, writes their `$jsonSchema`
validators, and creates or rebuilds their indexes, then answers one report per
collection saying what it changed. **Run it twice and the second run sends
nothing.**

- It is a **deployment step**, never a request-time one: `collMod` needs the
  `dbAdmin` role, and neither it nor an index build may run in a transaction.
- The relation store is a separate step because an application that uses
  identities alone keeps no tuples.
- **API keys are a separate step too**, and `syncMongoAdapter` does not run it:
  they are an opt-in port, separate from `JanusStores`. An application that configures them
  runs `syncMongoApiKeys(db)` beside the other sync, **before** it deploys the
  code that configures keys. `syncAll(db)` creates `apiKeys` as well, since
  importing the package registers its definition.
- **Invitations are a separate step too**, for the same reason: run
  `syncMongoInvitations(db)` before the code that configures `invitations`.
  `syncAll(db)` creates `invitations` as well.

```ts
for (const report of await syncMongoStores(db)) {
	console.log(report.name, report.created, report.indexes);
}
```

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `dryRun` | boolean | `false` | Compare and report, send nothing — a CI check, or a look before a deploy |
| `dropUnknownIndexes` | boolean | `false` | Drop indexes the server has and no definition names. Off: an index someone added on purpose is not this package's to remove |
| `session` | `ClientSession` | none | A session for the reads — not one inside a transaction |

`SyncOptions` and `SyncReport` are `@softistx/mongo`'s types, which is where the
sync comes from.

```ts
const reports = await syncMongoStores(db, { dryRun: true });
const pending = reports.filter(
	(report) => report.created || report.indexes.created.length + report.indexes.recreated.length > 0,
);
if (pending.length > 0) process.exitCode = 1; // the database is behind the code
```

## With `@softistx/mongo`'s `syncAll`

The definitions are exported — `users`, `sessions`, `tokens`, `socialLinks`, `passkeys`, `relations`, `apiKeys`, `invitations`, and
`janusCollections` (the first five, in sync order) — and defining them
registered them with `@softistx/mongo`. An application that already deploys with
`syncAll(db)` gets them synced with its own collections:

```ts
import '@softistx/janus-mongo'; // importing it registers the six definitions
import { syncAll, syncCollections } from '@softistx/mongo';
import { janusCollections, relations } from '@softistx/janus-mongo';

await syncAll(db); // every registered collection: yours, and the six of this package

// or name them yourself
await syncCollections(db, [...janusCollections, relations]);
```

Importing the package registers `relations` too, so `syncAll` creates it even
for an application that does not use permissions. It stays empty.

## What the database holds

The port's records, with the id under `_id` and nothing else renamed or
encoded: a document read in a shell reads like the record in the code.

| Collection | Holds | Indexes |
| --- | --- | --- |
| `users` | one user: `type`, `fields`, `logins`, `password`, `secondFactor`, `avatar`, `emailVerifiedAt`, `version`, … | `loginUnique` on `{ type, logins }`, unique — a login is unique **per user type** · `typeId` on `{ type, _id }`, for listing · `typeNameKey` on `{ type, nameKey }`, for `namePrefix` |
| `sessions` | one session, by the `sha256` of its token | `tokenHashUnique` · `userId` · `expiry`, a TTL index |
| `tokens` | one one-time token; `_id` **is** its `sha256`, beside `kind`, `codeHash`, `attempts`, … | `userId` · `expiry`, a TTL index |
| `socialLinks` | one linked external account; `_id` is generated, beside `provider`, `accountId`, `userId`, `email` and `createdAt` | `providerAccount` on `{ provider, accountId }`, unique — an account is linked once, case-sensitively · `userId`, for listing and deleting a user's links |
| `passkeys` | one registered passkey (WebAuthn credential); `_id` is generated, beside `credentialId`, `userId`, `publicKey` (stored verbatim), `counter`, `transports`, `aaguid`, `backupEligible`, `backedUp`, `name`, `createdAt` and `lastUsedAt`; an imported passkey also holds `rpId` and `userHandle` (absent on the others, which read as the instance's) | `credentialIdUnique` on `{ credentialId }`, unique — a credential is registered once, case-sensitively · `userId`, for listing and deleting a user's passkeys |
| `apiKeys` | one API key; `_id` is the key's id, beside `userId`, `name`, `secretHash` (the `sha256` of the secret, never the secret), `createdAt`, `expiresAt`, `lastUsedAt`, `revokedAt`, and `scopes`, `bound` (`{ type, id }`) and `expiryNotifiedAt` when set | `userId` on `{ userId, _id }`, for listing a user's keys in creation order · `bound` on `{ 'bound.type', 'bound.id', _id }`, partial (only bound keys), for listing and revoking one object's keys · `expiry`, a TTL index with a 30-day grace, whose range also serves the expiry-notice sweep |
| `invitations` | one invitation; `_id` is its id, beside `scope`, `email`, `name`, `role`, `locale`, `ref` (absent on older documents), `codeHash` (the `sha256` of the code, never the code), `invitedBy` (`null` when the system issued it), `status`, `version`, `createdAt`, `updatedAt`, `expiresAt`, `acceptedBy`, `acceptedAt`, `revokedAt`, `revokedBy`, `resentBy` and `type` (the user type the invitation is for; absent on older documents, which read as the first listed type) | `codeHashUnique` · `pendingUnique`, unique on `{ scope, email }` for `status: 'pending'` alone · `scopeStatus` on `{ scope, status, _id }` and `scope` on `{ scope, _id }` and `scopeRef` on `{ scope, ref, _id }`, for listing · `expiry`, a TTL index with a 30-day grace |
| `relations` | one tuple; `_id` **is** the tuple, `{ object: { type, id }, relation, subject: { type, id, relation? } }` | `objectRelation`, one hop forwards · `subjectObjects`, the reverse index `list()` walks |

- **No secret is stored.** Sessions and tokens hold the `sha256` of the
  secret; passwords a self-describing hash (`$scrypt$…`, `$argon2id$…`); a
  second factor's `secret` a TOTP secret `@softistx/janus` has already sealed
  with your application's key, kept byte for byte. Its key id is the second
  part of the value, so `{ 'secondFactor.secret': { $regex: '^v1\\.<id>\\.' } }`
  finds the secrets still sealed with a key being
  [rotated out](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/second-factor.md#rotating-the-keys).
- **Documents written by an earlier version need no migration.** A user
  without `secondFactor` reads as having none, and one without `avatar` as
  having no avatar, `null`; a second factor without
  `recoveryCodes` as one with no recovery codes, `[]`; a token without
  `codeHash` or `attempts` reads as `null` and `0`.
- **Recovery codes are stored as keyed hashes**, `secondFactor.recoveryCodes`,
  in the order written — never a code.
- **Ids are strings**, the UUIDv7s the core minted — never an `ObjectId`: the
  store mints nothing.
- **A tuple is unique by construction**, since it is its own `_id`, so writing
  a stored tuple again is a no-op rather than a duplicate. A subject set and
  its entity (`team:t1#members`, `team:t1`) are two different keys.
- `findObjects` is served by `subjectObjects` with no in-memory sort —
  measured, 11 keys examined for a page of 10.
- The collection names are fixed: `users`, `sessions`, `tokens`, `socialLinks`, `passkeys`, `relations`, `apiKeys`, `invitations`.
  Give the adapter a database of its own — `client.db('janus')` — so they
  never meet a collection of your application's.

## Upgrading: sync before you deploy

The validators are `additionalProperties: false`, `strict`, `error`. When a
version adds a field, the validator the previous sync wrote refuses it: from
0.2 to 0.3, `secondFactor` on every new user and `codeHash` and `attempts` on
every new token; from 0.4 to 0.5, `recoveryCodes` on every second factor
written. The same holds for a new value: from 0.5 to 0.6, the token kind
`stepUp`, from 0.6 to 0.7, the token kind `magicLink`, and from 0.8 to 0.9, the
token kind `changeEmail`, which the previous validator's `kind` enum refuses;
from 0.9 to 0.10, `avatar` on a write that sets one, and from 0.14 to 0.15, the token kind
`socialFlow` and the `socialLinks` collection with its unique index, and in the
0.17 release the token kind `passkeyRegistration` and the `passkeys`
collection with its unique `credentialIdUnique` index, and from 0.21 `revokedBy`, `resentBy` and `type` on every invitation write, and from 0.26 `device` and `lastUsedAt` on every session write (sign-in and renewal), and from 0.30 `amr` on every session write that carries one and on a second-factor challenge token, and from 0.34 `phoneVerifiedAt` on the write that proves a phone number (a user type with a `phone`). Run the sync
with the new version **before** the code that writes them:

```ts
import { syncMongoStores } from '@softistx/janus-mongo';

const reports = await syncMongoStores(db, { dryRun: true }); // look first
for (const report of reports) console.log(report.name, report);
await syncMongoStores(db); // then write the validators
```

The new fields are optional in the validator, and a widened enum refuses
nothing the previous version writes, so the previous version keeps working
against it while the deployment rolls. Deployed before the sync,
every sign-up and every one-time token fails with `STORE_FAILED`, caused by
`Document failed validation` (code 121) — from 0.5 to 0.6, every step-up
request only; from 0.6 to 0.7, every `magicLink.request` only; from 0.8 to 0.9, the
first write of a `changeEmail` token only; from 0.9 to 0.10, only a write
that sets an avatar; from 0.14 to 0.15, the first write of a `socialFlow` token only,
while a link written before the collection's index exists is not unique; in the
0.17 release, the first write of a `passkeyRegistration` token only, while a
passkey written before the collection's index exists is not unique; from 0.21, every invitation write that carries the three fields, the insert of `issue` included (it writes `revokedBy` and `resentBy` as `null` and `type` as given). No document is
rewritten either way.

**0.34 adds `phoneVerifiedAt`, written only for a user type with a `phone`**
([codes sent to a phone](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/phone-code.md)).
An application without one writes nothing new and needs no sync for it. With
one, run the sync before deploying: until then the first `phoneCode.confirm`
of each user — the write that proves the number, or the sign-up that creates
the user with it proved — fails with `STORE_FAILED`, caused by `Document
failed validation`. A document without the field reads as a number never
proved.

**0.40 adds `socialLinksSince`**, written when
`social.unverifiedHolder` replaces an unverified holder. With that option, run
the sync before deploying: until then the replacement fails with
`STORE_FAILED`, caused by `Document failed validation`, and nothing is written.
An application that never replaces a holder writes nothing new.

**A system invitation (`invitedBy: null`) needs the sync too.** The stored
validator the previous sync wrote types `invitedBy` as a string, so inserting
an invitation issued with `invitedBy: null` fails with `STORE_FAILED`, caused by
`Document failed validation`, until `syncMongoInvitations` (or `syncAll`) has
run with the new version. Invitations with an inviter are unaffected.

**0.10 adds the `avatar` slot, which `avatar.set` and `avatar.remove`
write.** `@softistx/janus` stores and returns it. Run the sync before deploying a
version that calls either: the strict validator the previous sync wrote
refuses the field, and that write fails with `STORE_FAILED`. Nothing else
fails before the sync: 0.10 leaves `avatar` out of the document of a user who
has none (a document without it reads as no avatar), so sign-up and every
other write still pass the old validator.

**From 0.4 to 0.5, finish the rollout before users hold recovery codes.** An
instance still on 0.4 reads a second factor without its `recoveryCodes`, and
writes the factor back whole when it accepts a code: a user who signs in
there loses the codes an instance of 0.5 gave them. Run the two side by side
only while no user has been given codes, which `@softistx/janus` does from
`secondFactor.activate` on.

## The TTL indexes are not the expiry

**The `apiKeys` TTL index has a grace**: it drops a key 30 days *after*
`expiresAt` (`expireAfterSeconds: 2592000`), not at it. The core refuses a
lapsed key on every read, so the grace changes nothing about who can sign in;
it keeps a key that just expired listable as expired, instead of vanishing from
its owner's list. A store that dropped the document answers `null`, which the
port allows. `deleteExpiredApiKeys` is not implemented either.

**The `invitations` TTL index has the same grace**: 30 days after `expiresAt`.
The core refuses a lapsed code on every read; the grace keeps an expired
invitation listable as expired, and `resend` can still revive it.
`deleteExpiredInvitations` is not implemented. To keep records past the grace,
see [Keeping history](#keeping-history).

## Keeping history

By default the `invitations` TTL index drops every invitation 30 days after
`expiresAt`, whatever its status. To keep a history, which an import with
`auth.invitations.importHistory` needs (its records are long past their
`expiresAt`), give `syncMongoInvitations` an `expiry`:

```ts
await syncMongoInvitations(db, {
	expiry: { graceDays: 30, keepAccepted: true, keepRevoked: true, keepLapsed: true },
});
```

- `keepAccepted` keeps accepted invitations.
- `keepRevoked` keeps revoked invitations.
- `keepLapsed` keeps lapsed pending ones (status `pending`). The index sees
  only the stored status, so it cannot tell an imported lapsed record from a
  native one: both stay, listed as pending, and an `issue` to their address
  still revokes them.
- The three are independent. With all three, the index's partial filter lists
  no status and drops nothing. Otherwise it lists the statuses left, derived
  from the schema. Changing any of them makes the sync drop and recreate the
  `expiry` index.

**Upgrading to 0.22: run `syncMongoInvitations` with the new option.** A changed
`expiry` makes the sync drop and recreate the `expiry` index (MongoDB cannot
alter a partial filter in place): a short window without it and a scan of the
collection. Run it **before** importing, since a record already past its grace
is dropped by the next TTL pass (every sixty seconds). `syncAll(db)` recreates
the default index and undoes the option.

MongoDB's TTL monitor runs every sixty seconds, so a lapsed session can stay
readable for up to a minute. The core compares `expiresAt` on every read, and
that is what expires it; the TTL index only keeps storage tidy. It is also why
`deleteExpiredSessions` and `deleteExpiredTokens` are not implemented, and
`auth.collectExpired()` answers `UNSUPPORTED` with this adapter.

## Partitioned layout

`syncMongoStoresPartitioned(db)` and `syncMongoInvitationsPartitioned(db)` create
the `partitioned*` collections for `createMongoStores(db, { partition })` and
`createMongoInvitations(db, { partition })`, with `partition` leading every
non-TTL index. `syncAll(db)` does not create them. Idempotent like the others.
See the [partitions guide](partitions.md).

## See also

- [Wiring the stores](wiring.md) — `createMongoStores`, `createMongoRelations`, and what a failure looks like
- [`@softistx/mongo`](https://github.com/softistx/nxgt-data/blob/develop/packages/mongo/README.md) — `syncAll`, `syncCollections`, `SyncReport`

## Backfilling name keys

`list({ namePrefix })` searches the `nameKey` field, which `@softistx/janus`
0.66 writes with every user. A user written before has none, and is found by
name only after the next write that sets their fields. To index them at once,
fold their name field once, with the same rule the core uses (NFKC, lowercase,
white space collapsed, 128 characters). `name` is the default field; use your
`displayName`:

```ts
const users = db.collection('users');
for await (const user of users.find({ nameKey: { $exists: false }, 'fields.name': { $type: 'string' } })) {
	const nameKey = Array.from(
		String(user.fields.name).normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim(),
	)
		.slice(0, 128)
		.join('');
	if (nameKey !== '') await users.updateOne({ _id: user._id }, { $set: { nameKey } });
}
```

It does not move `version` or `updatedAt`, so a concurrent write is never
refused; the core recomputes the key on the user's next fields write.
