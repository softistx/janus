# Partitions: several issuers in one database

`createMongoOAuth(db, { partition })` is the store of one issuer among several
in a database, for `createOAuthIssuers()` in `@softistx/janus-oauth`. It is
opt-in. Without `partition` the storage is exactly what it always was.

```ts
import {
	createMongoOAuth,
	createMongoSigningKeys,
	syncMongoOAuthPartitioned,
} from '@softistx/janus-oauth-mongo';

await syncMongoOAuthPartitioned(db); // a deployment step, with dbAdmin

const store = createMongoOAuth(db, { partition: tenant.issuer });
const keys = createMongoSigningKeys(db, { encryptionKey, partition: tenant.issuer });
```

## The layout

The partitioned store uses eight collections of its own, so the default ones are
not touched and both can sit in one database:

| Collection | Same as |
| --- | --- |
| `oauthPartitionedClients` | `oauthClients` |
| `oauthPartitionedRequests` | `oauthRequests` |
| `oauthPartitionedCodes` | `oauthCodes` |
| `oauthPartitionedDeviceAuthorizations` | `oauthDeviceAuthorizations` |
| `oauthPartitionedGrants` | `oauthGrants` |
| `oauthPartitionedAccessTokens` | `oauthAccessTokens` |
| `oauthPartitionedRefreshTokens` | `oauthRefreshTokens` |
| `oauthPartitionedEndedSessions` | `oauthEndedSessions` |

and the signing keys, whose collection (`oauthSigningKeys`) was partitioned
already: pass the same `partition` string to `createMongoSigningKeys`.

The DPoP replay cache (`oauthDpopReplay`, `createMongoDPoPReplayCache`) is not
partitioned either: its keys carry no partition, `syncMongoOAuthPartitioned`
syncs it, `purgeMongoOAuthPartition` leaves it, and its TTL empties it.

- Each document has the same fields as before plus `partition`.
- `_id` is `JSON.stringify([partition, id])` (the signing keys' form), so a
  client id, a secret hash or a grant id of one partition is a different key in
  another. The unique index on a secret hash is still the primary key.
- Every index except the TTL ones starts with `partition`:
  `{ partition, userId }`, `{ partition, grantId }`, and the grant's unique
  `{ partition, userId, clientId, resource }`: two issuers can each hold a grant
  for the same user, client and resource. A TTL index stays on its own field,
  since MongoDB only expires on a single-field index.
- The definitions are derived from the default ones, so a field added there
  reaches both layouts. `oauthPartitionedCollections` lists them for
  `@softistx/mongo`'s `syncAll`.

## Migrating a deployment that opts in

The partitioned collections start empty. A deployment with records moves them
once. Do it in a window with no traffic, or sign users out afterwards: a record
written to the old collections after the copy is lost.

1. **Create the new collections.** `await syncMongoOAuthPartitioned(db)`.
2. **Copy each collection, rewriting `_id` and adding `partition`.** The partition
   is the issuer's name; the key is `JSON.stringify([partition, id])`:

   ```ts
   const PAIRS = [
   	['oauthClients', 'oauthPartitionedClients'],
   	['oauthRequests', 'oauthPartitionedRequests'],
   	['oauthCodes', 'oauthPartitionedCodes'],
   	['oauthGrants', 'oauthPartitionedGrants'],
   	['oauthAccessTokens', 'oauthPartitionedAccessTokens'],
   	['oauthRefreshTokens', 'oauthPartitionedRefreshTokens'],
   	['oauthEndedSessions', 'oauthPartitionedEndedSessions'],
   ] as const;

   for (const [from, to] of PAIRS) {
   	let batch = [];
   	for await (const doc of db.collection(from).find()) {
   		batch.push({ ...doc, _id: JSON.stringify([partition, doc._id]), partition });
   		if (batch.length === 500) {
   			await db.collection(to).insertMany(batch);
   			batch = [];
   		}
   	}
   	if (batch.length > 0) await db.collection(to).insertMany(batch);
   }
   ```

3. **Check the counts** of each pair (`countDocuments`).
4. **Switch** the store to `createMongoOAuth(db, { partition })`.
5. **Keep the signing keys' partition.** If they were stored under `partition:
   'default'`, either keep using that for `createMongoSigningKeys`, or re-insert
   them under the issuer's name; their ciphertext is bound to the partition, so a
   changed `partition` needs new keys (`rotateSigningKeys`), not an edit.
6. **Drop the old collections** once you are sure (`oauthClients` ... except
   `oauthSigningKeys`), or keep them as a backup until the TTL monitor has
   emptied the short-lived ones.

To go back, copy the other way: take `_id` from the JSON array's second element
and remove `partition`.

## Purging a partition

`purgeMongoOAuthPartition` removes an issuer for good. **It is destructive and
cannot be undone**: the clients, requests, codes, device authorizations, grants, access tokens,
refresh tokens, ended sessions and signing keys of the partition are deleted
from the database.

```ts
import { purgeMongoOAuthPartition } from '@softistx/janus-oauth-mongo';

const deleted = await purgeMongoOAuthPartition(db, { partition: 'issuer-a' });
// { clients: 2, requests: 0, codes: 1, deviceAuthorizations: 0, grants: 5, accessTokens: 9, refreshTokens: 5, endedSessions: 0, signingKeys: 2 }
```

- Every delete is filtered on the exact `partition`: another partition and the
  default (unpartitioned) collections are never touched.
- It is idempotent: a second run, or a partition that never existed, answers
  zeros.
- A missing, empty or non-string `partition` is a `TypeError`, before any I/O.
  There is no "purge everything".
- It is not a transaction. The collections are emptied one after the other (the
  tokens, codes and requests first, the signing keys last); an outage is a
  `StoreFailure`, and running it again finishes the job.
- Stop serving the issuer first: a request still in flight can write a record
  after its collection was emptied. A second run removes it.
- Once the signing keys are gone, no JWT access token of the partition verifies
  any more, and the keys cannot be recovered. `signingKeys: false` keeps them.
- The partition named `default` is also the key set of an unpartitioned
  deployment (`createMongoSigningKeys(db)` with no `partition`), so purging it
  must say `signingKeys: true` or `signingKeys: false`; leaving it out is a
  `TypeError`.

## Traps

- It is a different layout. Turning `partition` on over a database with records
  starts with none until you migrate.
- Run `syncMongoOAuthPartitioned`, not only `syncMongoOAuth`: without it the
  unique grant index and the validators are missing.
- A partition is a name you choose. Two issuers that share one share every
  record. Derive it from the issuer, never from the request.
- A document whose `_id` is not `JSON.stringify([partition, id])` for the store's
  partition is refused as a `StoreFailure` rather than guessed at.
