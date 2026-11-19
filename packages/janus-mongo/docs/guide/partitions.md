# Partitions: several user pools in one database

`createMongoStores(db, { partition })` and `createMongoInvitations(db, { partition })`
keep several pools in one database, one per issuer or tenant. It is opt-in.
Without `partition` the storage is exactly what it always was.

```ts
import { janus } from '@softistx/janus';
import {
	createMongoInvitations,
	createMongoStores,
	syncMongoInvitationsPartitioned,
	syncMongoStoresPartitioned,
} from '@softistx/janus-mongo';

await syncMongoStoresPartitioned(db); // a deployment step, with dbAdmin
await syncMongoInvitationsPartitioned(db); // only if you use invitations

const a = createMongoStores(db, { partition: 'issuer-a' });
const b = createMongoStores(db, { partition: 'issuer-b' });
// ada@example.test can be a user in a and another, independent, user in b.
const authA = janus({ user, password: { login: 'email' }, hasher, store: a });
```

## What is isolated

Everything the stores read or write: users (`findUser`, `findUsers`,
`findUserByLogin`, `listUsers`, `countUsers`, `updateUser`, `deleteUser`), sessions, one-time
tokens, social links, passkeys and invitations. A record of one partition does
not exist from another: `findUser(idOfA)` from `b` answers `null`, a token
hash spent in `a` is unspent in `b`, a credential id registered in `a` is not
found from `b` and may be registered again there.

Inside one partition nothing relaxes: a second user with a login is
`LOGIN_TAKEN`, a credential is registered once, one pending invitation per
scope and address.

## The layout

The partitioned stores use collections of their own, so the default ones are
not touched and both layouts can sit in one database:

| Collection | Same as |
| --- | --- |
| `partitionedUsers` | `users` |
| `partitionedSessions` | `sessions` |
| `partitionedTokens` | `tokens` |
| `partitionedSocialLinks` | `socialLinks` |
| `partitionedPasskeys` | `passkeys` |
| `partitionedInvitations` | `invitations` (`options.collection` renames it) |

- Each document has the same fields as before plus `partition`.
- A document keyed by a string (user, session, token, invitation) has
  `JSON.stringify([partition, id])` for `_id`, so an id or a token hash of one
  partition is a different key in another. Social links and passkeys keep their
  generated `ObjectId`.
- `auth.social.countLinks({ provider })` counts within the partition the stores are
  bound to, served by the `{ partition, provider, accountId }` index.
- Every index that is not a TTL index starts with `partition`: `loginUnique` is
  `{ partition, type, logins }`, `credentialIdUnique` is `{ partition, credentialId }`,
  `tokenHashUnique` is `{ partition, tokenHash }`, `pendingUnique` is
  `{ partition, scope, email }`. A TTL index stays on `expiresAt`, since MongoDB
  only expires on a single-field index.
- They are copies of the default definitions, not registered with
  `@softistx/mongo`: `syncAll(db)` does **not** create them. Run
  `syncMongoStoresPartitioned(db)` (and `syncMongoInvitationsPartitioned(db)`,
  which takes the same `collection` and `expiry` options as
  `syncMongoInvitations`).

## Exports

`partitionedUsers`, `partitionedSessions`, `partitionedTokens`,
`partitionedSocialLinks`, `partitionedPasskeys` and `partitionedInvitations` are
the definitions (not registered with `syncAll`); `janusPartitionedCollections` is
the five identity ones in sync order. The option types are `MongoStoresOptions`,
`MongoInvitationsOptions` and `PartitionOption`.

A list cursor is the stored key, so within a partition users and invitations
page in the order of `JSON.stringify([partition, id])`; for ids made of
characters below `"` (a space, `!`) that differs from raw-id order. Paging is
still complete and stable.

## Purging a partition

`purgeMongoStoresPartition` and `purgeMongoInvitationsPartition` remove a user
pool for good. **They are destructive and cannot be undone**: the users,
sessions, tokens, social links, passkeys and invitations of the partition are
deleted from the database.

```ts
import {
	purgeMongoInvitationsPartition,
	purgeMongoStoresPartition,
} from '@softistx/janus-mongo';

const stores = await purgeMongoStoresPartition(db, { partition: 'issuer-a' });
// { users: 12, sessions: 3, tokens: 1, socialLinks: 0, passkeys: 7 }
const { invitations } = await purgeMongoInvitationsPartition(db, {
	partition: 'issuer-a',
	collection: 'orgInvites', // the one given to createMongoInvitations, if any
});
```

- Every delete is filtered on the exact `partition`: another partition and the
  default (unpartitioned) collections are never touched.
- Idempotent: a second run, or a partition that never existed, answers zeros.
- A missing, empty or non-string `partition` is a `TypeError`, before any I/O.
  There is no "purge everything".
- Not a transaction: collections are emptied one after the other (sessions,
  tokens, passkeys and social links first, the users last); an outage is a
  `StoreFailure`, and running it again finishes the job.
- Stop serving the pool first: a request still in flight can write a record
  after its collection was emptied. A second run removes it.
- Relations and API keys are not partitioned and are not touched.

## What a partition is not

- **It is not migrated.** Existing users in `users` are not seen by a
  partitioned store. Moving them is a one-off script of yours: read each
  document, write it through the partitioned store.
- **Relations and API keys are not partitioned.** `createMongoRelations` and
  `createMongoApiKeys` take no `partition` yet; `createMongoAdapter(db)` stays
  unpartitioned. Wire `store` from `createMongoStores(db, { partition })`
  explicitly.
- **A partition is a non-empty string**, anything else is a `TypeError` at
  wiring time. Two applications writing the same partition name share it.
- **It is a logical isolation, not a security boundary**: one database user
  reads every partition.
