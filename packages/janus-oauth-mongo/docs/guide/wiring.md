# Wiring the store to MongoDB

```ts
import { createMongoOAuth, syncMongoOAuth } from '@softistx/janus-oauth-mongo';

await syncMongoOAuth(db); // once per deployment
const store = createMongoOAuth(db); // an OAuthStore, for createOAuthServer({ store })
```

`db` is the `Db` of the connection your application opened with
`@softistx/mongo`. The store opens no connection of its own and creates nothing at
request time.

## What MongoDB must be

**A replica set or a sharded cluster.** `rotateRefreshToken` stores the new
access and refresh tokens and marks the old one rotated in one transaction,
because the port asks for all or nothing. On a standalone `mongod` the first
rotation rejects with a `StoreFailure`; every other method works there. A
single-node replica set is enough for development.

**Reads go to the primary.** The store opens its eight OAuth collections, and the signing-key store its own,
with
`{ readPreference: 'primary' }` whatever the connection's default is: after it
stores a token pair the server re-reads the grant, and a lagging secondary
could answer the grant as standing when a revoke has just been acknowledged.

## Collections and indexes: `syncMongoOAuth`

```ts
function syncMongoOAuth(db: Db, options?: SyncOptions): Promise<SyncReport[]>;
```

It creates the ten collections (`oauthDpopReplay` backs `createMongoDPoPReplayCache`), writes their `$jsonSchema` validators and
creates or rebuilds their indexes, then answers one report per collection.
**Run it twice and the second run sends nothing.** It is a deployment step,
never a request-time one: it needs the `dbAdmin` role. `dryRun` reports
without sending; `dropUnknownIndexes` drops indexes no definition names.
An application that deploys with `@softistx/mongo`'s `syncAll(db)` already syncs
these collections, since importing the package registers them.

| Collection | Indexes |
| --- | --- |
| `oauthClients` | TTL on `expiresAt`, 24 h grace (`CLIENT_GRACE_SECONDS`) |
| `oauthRequests` | TTL on `expiresAt` |
| `oauthCodes` | `userId`; partial `sid`; TTL on `expiresAt`, 24 h grace (`CODE_GRACE_SECONDS`) |
| `oauthGrants` | unique `(userId, clientId, resource)`; partial `bound` on `(bound.type, bound.id, _id)` |
| `oauthAccessTokens` | `grantId`, `userId`; partial `sid`; TTL on `expiresAt` |
| `oauthRefreshTokens` | `grantId`, `userId`; partial `sid`; TTL on `absoluteExpiresAt` |
| `oauthDeviceAuthorizations` | unique `userCodeHash`; `userId`; partial `sid`; TTL on `expiresAt`, 24 h grace (`DEVICE_GRACE_SECONDS`) |
| `oauthEndedSessions` | TTL on `expiresAt` |
| `oauthDpopReplay` | TTL on `expiresAt`, no grace: a lapsed document counts as unused whether or not the monitor has reaped it |

**Token chains.** Access and refresh tokens keep the optional `chainId` of their sign-in, in both layouts, absent on tokens stored before it (never `null`). **Both token validators change**: run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) **before you deploy**, or every code exchange answers `Document failed validation` (code 121). No index and no data migration: `revokeTokenChain` filters on `grantId`, which is indexed.

**Token exchange (RFC 8693).** The access-token collections keep the optional `actor` of a delegated token (`{ sub, clientId? }`, absent when not given, never `null`), in both layouts, and the client validator accepts `urn:ietf:params:oauth:grant-type:token-exchange` in `grantTypes`. Without the schema change the actor would be dropped and introspection would report an impersonation. **Two validators change** (`oauthClients` and both access-token collections): run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) before deploying, or a write answers `Document failed validation`. `revokeClientGrants` also revokes the tokens a client holds under another client's grant. [Guide](https://github.com/softistx/janus/blob/develop/packages/janus-oauth/docs/guide/token-exchange.md#revocation).

**Authorization details (RFC 9396).** The store keeps the optional `authorizationDetails` of requests, codes, grants, access and refresh tokens and device authorizations, in both layouts, and `authorizationDetailsTypes` of clients, absent when not given. A record's details are stored as **one canonical JSON string** (keys sorted, arrays in order; a detail's keys such as `$x` or `a.b` collide with MongoDB's field rules, and nothing queries them) and parsed back on every read; a stored value that is not a JSON list of objects is a `TypeError` naming the store, never the value. `upsertGrant` removes a grant's details when the new consent has none, and an approval carrying no details removes a device authorization's asked ones. **Seven validators change** (`oauthClients`, `oauthRequests`, `oauthCodes`, `oauthGrants`, both token collections and `oauthDeviceAuthorizations`): run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) **before you deploy** the new server, or a write that carries a field answers `Document failed validation` (code 121). Rows already stored need no migration. [Guide](https://github.com/softistx/janus/blob/develop/packages/janus-oauth/docs/guide/store.md#authorization-details).

**DPoP (RFC 9449).** The store keeps the optional `jkt` of access and refresh tokens, `dpopJkt` of requests and codes, and `dpopBoundAccessTokens` of clients, in both layouts, absent when not given. **Four validators change** (`oauthClients`, `oauthRequests`, `oauthCodes` and both token collections): run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) before the first write of a new field, or MongoDB answers `Document failed validation`. `createMongoDPoPReplayCache(db)` is the replay cache of the `dpop` option ([guide](https://github.com/softistx/janus/blob/develop/packages/janus-oauth/docs/guide/dpop.md#the-mongodb-replay-cache)):

```ts
import { createOAuthServer } from '@softistx/janus-oauth';
import { createMongoDPoPReplayCache, createMongoOAuth } from '@softistx/janus-oauth-mongo';

const oauth = createOAuthServer({
	auth,
	store: createMongoOAuth(db),
	issuer: 'https://auth.example.com',
	resources: { 'https://api.example.com/mcp': { scopes: ['read'] } },
	dpop: { replay: createMongoDPoPReplayCache(db) }, // one atomic upsert per proof
});
```

**Device authorizations (RFC 8628).** `createMongoOAuth` implements the store's `device` capability, so `createOAuthServer({ deviceAuthorization: { verificationUri } })` works over it ([guide](https://github.com/softistx/janus/blob/develop/packages/janus-oauth/docs/guide/device.md)). The `_id` is `sha256(device_code)` and the unique `userCodeHash` index is what keeps two requests from sharing a user code: **run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) before you deploy**, or the index is missing. A poll that names another client or resource answers `absent` and writes nothing, and an approval is handed over once, even under concurrent polls. `deleteUserGrants` removes the user's device authorizations too.

**The unique index on each secret hash is `_id`**: a code and a token are keyed
by `sha256(secret)`, so a duplicate hash cannot exist.

## Expiry: TTL indexes are hygiene

MongoDB's TTL monitor runs about every 60 seconds, and can run later under load.
A record is therefore **readable for a minute or more after it lapsed**. The
store answers it as it is stored (rule 3 of the port) and the server compares
`expiresAt` on every read, so nothing relies on the monitor. `consumeOAuthCode`
and `rotateRefreshToken` compare `expiresAt` with the `now` they are given, in
the same conditional write.

- **Codes keep 24 hours past `expiresAt`**: a code spent and presented again
  must answer `replayed`, which revokes its grant, not `absent`.
- **Refresh tokens expire on `absoluteExpiresAt`**, not on the sliding
  `expiresAt`: a token rotated long ago must stay as long as its chain can live
  (30 days sliding, 90 days at most), or a stolen copy replayed after it
  lapsed would not be recognised as reuse.
- **Metadata clients keep 24 hours** after `expiresAt`, as storage hygiene only: a lapsed copy is fetched again, and a failed refetch is `invalid_client`, never answered from the stale copy.
- Grants never expire: they are what a user allowed.

`deleteExpiredOAuthRecords` is not implemented; the TTL indexes replace it.

`listGrantsBySid` is implemented too, over the access and refresh tokens: a partial index `sid` on each (tokens with a `sid` only) serves it, so run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` with partitions) after upgrading.

`listBoundGrants` is implemented too, for bound grants: a partial index `bound` on `{ 'bound.type', 'bound.id', _id }` (grants with a `bound` only) serves it, so run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` in the partitioned layout) on an existing database before deploying: the earlier validator refuses a grant with a `bound` (`Document failed validation`, code 121), and the sync replaces it and creates the index.

Pushed authorization requests need the same re-sync: a client's `requirePushedAuthorizationRequests` is refused by the earlier `oauthClients` validator (code 121) until `syncMongoOAuth(db)` replaces it. So is a client's `postLogoutRedirectUris` (RP-Initiated Logout): run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)`) before deploying. The same goes for a client's `backchannelLogoutUri` and `backchannelLogoutSessionRequired` (Back-Channel Logout). A pushed request itself is an ordinary `oauthRequests` document.

`claimRefreshReuse` is implemented, so `lifetimes.refreshReuseGrace` works: one conditional `updateOne` increments `toleratedUses` on a spent, unrevoked refresh token while it is below the server's limit. A token rotated before the field existed counts as 0. No index and no data migration, but run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` with partitions) before turning the option on: the earlier refresh-token validator refuses the field.

`listClients`, `listClientGrants` and `revokeClientGrants` are implemented (`clientId` index on grants, access and refresh tokens): pages are read by `_id` order with a cursor, and a `clientId` index on grants and on both token collections serves them. Run `syncMongoOAuth(db)` to create those indexes on an existing database.

`withdrawApproval` and `restoreGrant` are implemented too, so `oauth.grants.undoApproval` works: one `deleteOne` of an unconsumed code (or `updateOne` of an unconsumed device authorization), then one `updateOne` of the grant whose filter is the whole state the approval left. They add no field and no index: nothing to sync.

`revokeSession` and `isSessionRevoked` are implemented, so `oauth.revokeSession(sid)` works. The first writes the tombstone (one upsert that keeps the later `until`), then deletes the session's unconsumed codes, denies its approved, unconsumed device authorizations and sets `revokedAt` on its access and refresh tokens, spent ones included. It is deliberately not a transaction: the server re-reads the tombstone after each write. `isSessionRevoked` is one `findOne` on the primary. Run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` with partitions) before deploying.

`countClients` is implemented as one `countDocuments` on the clients collection, filtered on the store's partition when it has one and on `source` when one is asked for:

```ts
const used = await oauth.grants.countClients({ source: 'registered' }); // for a quota, through the server built over the store
const all = await store.countClients?.(); // on the store itself (optional on the port, hence `?.`): every client, lapsed metadata clients included while stored
```

An index `source` on `{ source }` (`{ partition, source }` in the partitioned layout, where it also serves the count of a whole partition) serves it. Run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` with partitions) on an existing database to create it; without it the count is still right, and scans the collection. Do not count in the collection yourself: its name and fields are not a contract.

## How each method stays atomic

| Method | One driver call |
| --- | --- |
| `consumeOAuthCode` | `findOneAndUpdate` on `{ _id, consumedAt: null, expiresAt > now }`; on no match, one read tells `replayed` from `absent` |
| `consumeAuthorizationRequest` | `findOneAndDelete` |
| `rotateRefreshToken` | transaction: `findOneAndUpdate` on `{ _id, rotatedAt: null, revokedAt: null, expiresAt > now }`, then the new pair; the loser reads `reused` or `absent` |
| `upsertGrant` | upsert on the unique key, `$setOnInsert` for `id` and `createdAt` |
| `revokeGrant` | a pipeline update keeping the first `revokedAt`, then the grant's tokens still standing |
| `revokeGrantsByResource` | `updateMany` on `{ resource: <equals> or { $ne: <differs> }, revokedAt: null }` over grants, then access and refresh tokens (no index on `resource`: a scan); `dryRun` uses `countDocuments` |
| `revokeAccessToken`, `revokeRefreshToken` | a pipeline update keeping the first `revokedAt` |
| `insert…` | `insertOne`; a duplicate `_id` is a retry and writes nothing |
| `revokeTokenChain` | `updateMany` over the open refresh then access tokens of `{ grantId, chainId }` (`$exists: false` without one), repeated until a pass closes nothing, then a `countDocuments` of the grant's standing tokens; not a transaction, the server re-reads after each write |

## Failures

Every rejection from the driver is a `StoreFailure` from `@softistx/janus`, with the
driver's error as `cause` and `operation` the method. Nothing answers `null`,
`false`, `0` or `absent` for an error. A duplicate key on an index other than
`_id` is reported as a failure too: it means an index this adapter never wrote
on purpose.

## Signing keys

`createMongoSigningKeys(db, { encryptionKey, partition? })` is the
`SigningKeyStore` for JWT access tokens. It reads from the primary too, and
`promote` (which retires the current key and promotes the next, all or
nothing) needs a replica set, like a refresh rotation. `partition` keeps
several key sets in one collection; two partitions never see each other's
keys. The master key, the encryption and what to do when the key is lost are in
the [README](../../README.md#encrypted-signing-keys); rotating the master key
without losing the keys is [there too](../../README.md#rotating-the-master-key).
