# @softistx/janus-oauth-mongo

The MongoDB store for [`@softistx/janus-oauth`](https://github.com/softistx/janus/tree/develop/packages/janus-oauth),
on [`@softistx/mongo`](https://github.com/softistx/nxgt-data/blob/develop/packages/mongo/README.md): the clients,
pending authorization requests, codes, grants and hashed tokens of your
OAuth authorization server, in the database your application already runs.

It implements the `OAuthStore` port and passes the
`@softistx/janus-oauth/conformance` suite against a real `mongod`, outages
included, on every CI run.

## Install

Public on npmjs:

```sh
bun add @softistx/janus-oauth-mongo @softistx/janus-oauth @softistx/janus @softistx/mongo mongodb zod
bun add -d typescript        # 6 or 7
```

Every peer is required: `@softistx/janus-oauth`, whose port it implements;
`@softistx/janus`, whose `StoreFailure` it throws (a peer, so `instanceof` holds
in your code); `@softistx/mongo` (`>=0.30.1 <1`), `mongodb` (7.x or 8.x) and `zod`
(4.x), the libraries the application already opened its connection with.

`mongodb` 8 needs `@softistx/mongo` 0.36.0 or later and Node 22.24 or later.

MongoDB must be a **replica set or a sharded cluster**: refresh-token
rotation is a transaction. See [the wiring page](docs/guide/wiring.md#what-mongodb-must-be).

## Usage

```ts
import { createOAuthServer } from '@softistx/janus-oauth';
import { createMongoOAuth, syncMongoOAuth } from '@softistx/janus-oauth-mongo';
import { connectMongo } from '@softistx/mongo';

// MONGO_URI is yours and must point at a replica set; so are the issuer and the resource URL below.
const db = (await connectMongo(process.env.MONGO_URI ?? 'mongodb://localhost:27017')).db;

await syncMongoOAuth(db); // a deployment step: collections, validators, indexes

const oauth = createOAuthServer({
	auth, // your janus() instance
	store: createMongoOAuth(db),
	issuer: 'https://auth.example.com',
	resources: { 'https://api.example.com/mcp': { scopes: ['read'] } },
});
```

For DPoP-bound tokens (RFC 9449), add the replay cache to the same database: `dpop: { replay: createMongoDPoPReplayCache(db) }`. **Run `syncMongoOAuth(db)` first**: four validators change, and it creates `oauthDpopReplay` ([wiring](docs/guide/wiring.md#collections-and-indexes-syncmongooauth)).

## What it holds

| Collection | Key (`_id`) | Dropped by the TTL monitor |
| --- | --- | --- |
| `oauthClients` | `client_id`; the optional string arrays `allowedScopes` and `defaultScopes` for the [client credentials grant](https://github.com/softistx/janus/blob/develop/packages/janus-oauth/docs/guide/client-credentials.md) (kept as written: the order, `[]` and absent apart) | 24 h after `expiresAt` (a registered client has none and stays) |
| `oauthRequests` | request id (`par:` + hash for a pushed authorization request); an optional `authorizationDetails` (canonical JSON text, here and on codes, grants, tokens and device authorizations) | at `expiresAt` |
| `oauthCodes` | `sha256(code)` | 24 h after `expiresAt`, so a replay is still told from an unknown code |
| `oauthGrants` | grant id | never; unique on `(userId, clientId, resource)` |
| `oauthAccessTokens` | `sha256(token)`; an optional `actor` (`{ sub, clientId? }`) for a token delegated by a [token exchange](https://github.com/softistx/janus/blob/develop/packages/janus-oauth/docs/guide/token-exchange.md) | at `expiresAt` |
| `oauthRefreshTokens` | `sha256(token)` | at `absoluteExpiresAt`, the 90-day chain cap |
| `oauthDeviceAuthorizations` | `sha256(device_code)` | 24 h after `expiresAt` (`DEVICE_GRACE_SECONDS`), so a replayed poll is still told from an unknown device code; unique on `userCodeHash`, indexed on `userId`, `clientId` and (sparse) `grantId` |
| `oauthEndedSessions` | the `sid` of a session ended by `revokeSession` | at `expiresAt`; storage hygiene only, `isSessionRevoked` compares the date itself |
| `oauthDpopReplay` | `replayKey(jkt, jti)`, a spent DPoP proof | at its `expiresAt`; storage hygiene only, a lapsed document counts as unused |
| `oauthSigningKeys` | `[partition, kid]` as JSON | at `publishUntil`, so a retired key is dropped once published no longer; unique `current` and `next` per partition |

A device authorization (`oauthDeviceAuthorizations`, `oauthPartitionedDeviceAuthorizations` when partitioned) is stored for the device grant of `@softistx/janus-oauth`: the unique index on `userCodeHash` is created by `syncMongoOAuth` (or `syncMongoOAuthPartitioned`), so **run it before you enable the device grant**. It creates the `userCodeHash` unique index and the `userId`, `grantId` and `clientId` indexes; if it is skipped, the clients validator answers code 121 for a client that lists the device URN. Revoking a grant spends the approved device authorizations it covers. `purgeMongoOAuthPartition` empties the partition's device authorizations and counts them as `deviceAuthorizations`.

The OpenID Connect fields are optional in every schema and **absent when not
given**, never `null`: `nonce` on requests, codes and tokens; `acrValues`, `maxAge`, `prompt` and `loginHint` on requests; `authTime`, `amr`,
`acr` and `sid` on codes, tokens and approved device authorizations; `tokenEndpointAuthMethod` and `secretHash` (the
`sha256` of a confidential client's secret) on clients. A document written
before them reads back unchanged, and `syncMongoOAuth` updates the validators
without touching a document. **Run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` in the partitioned layout) after upgrading**: the earlier validators refuse the new `sid` field (code 121) on codes, tokens and device authorizations.

No secret is stored in the clear: tokens and codes only as hashes, the hash being
the unique `_id`, and a signing key's private JWK only as AES-GCM ciphertext.
**TTL indexes are storage hygiene, not the expiry**: MongoDB's monitor runs
about every 60 seconds, so a lapsed record can be read for a minute or more;
the server compares `expiresAt` on every read.

A client's `backchannelLogoutUri` (string) and `backchannelLogoutSessionRequired` (boolean) are optional fields of the `oauthClients` document too: run `syncMongoOAuth(db)` first, as below.

A client's `postLogoutRedirectUris` (RP-Initiated Logout) is an optional array of strings on the `oauthClients` document, stored as written; on an existing database run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` in the partitioned layout) first, or the older validator refuses the field (code 121).

Pushed authorization requests (RFC 9126) add no collection or index: a pushed request is a document of `oauthRequests` under its `par:` id, and a client's `requirePushedAuthorizationRequests` is stored as written (`true`, `false` or absent). On an existing database run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` in the partitioned layout) before deploying: the earlier `oauthClients` validator refuses the new field (`Document failed validation`, code 121) and the sync replaces it.

## Atomicity

- `consumeOAuthCode` and `rotateRefreshToken` decide the winner in one
  conditional write on one document; the loser is told `replayed` / `reused`.
- `rotateRefreshToken` also stores the new pair, all or nothing, in a transaction.
- `revokeGrant` is idempotent, keeps the first `revokedAt`, and revokes again
  the tokens stored since.
- `revokeGrantsByResource` revokes the standing grants and tokens of a resource
  (or of every other one) with `updateMany`, or counts them with `dryRun`; a
  second call changes nothing.
- `upsertGrant` keeps the existing grant's `id` and `createdAt`.

Details, the sync options and failures are in the [documentation](docs/README.md); an error message is looked up in [troubleshooting](docs/troubleshooting.md). The server it plugs into is wired end to end in [An MCP server, end to end](https://github.com/softistx/janus/blob/develop/packages/janus-oauth/docs/guide/oauth.md).

## API

| Export | What it is |
| --- | --- |
| `createMongoOAuth(db, { partition? })` | The `OAuthStore` of `@softistx/janus-oauth` over one `Db`: pass it as `store` to `createOAuthServer`. With `partition`, the store of one issuer among several in the database: partition-scoped keys and indexes, in eight `oauthPartitioned*` collections, plus `oauthSigningKeys` ([guide](docs/guide/partitions.md)) |
| `createMongoDPoPReplayCache(db, { clock? })` | The `DPoPReplayCache` of `@softistx/janus-oauth` (RFC 9449 §11.1) over one `Db`, collection `oauthDpopReplay`: `spend(key, expiresAt)` is one atomic upsert, `true` on first use, `false` on a replay, `StoreFailure` on an outage. `clock` is for specs. Its keys carry no partition, so `syncMongoOAuthPartitioned` syncs it too |
| `createMongoSigningKeys(db, { encryptionKey, partition? })` | The `SigningKeyStore` for JWT access tokens: private JWKs encrypted with AES-256-GCM, collection `oauthSigningKeys`. `encryptionKey` is 32 bytes (a `Uint8Array`), or a non-empty list of them to rotate it (the first seals, any opens); `partition` keeps several key sets apart (default `default`) |
| `resealMongoSigningKeys(db, { encryptionKey, partition? })` | Re-encrypts the partition's stored private keys under the first `encryptionKey` of the list, with a compare-and-set per record, and answers `{ resealed, current, skipped }`. Idempotent; a record no key opens rejects with `StoreFailure` ([rotating the master key](#rotating-the-master-key)) |
| `purgeMongoOAuthPartition(db, { partition, signingKeys? })` | **Destructive, not undoable.** Deletes every document of one partition in the eight `oauthPartitioned*` collections and the partition's signing keys, and answers `{ clients, requests, codes, deviceAuthorizations, grants, accessTokens, refreshTokens, endedSessions, signingKeys }`, the count deleted per collection. Idempotent (zeros the second time), never touches the default layout nor another partition, and throws a `TypeError` for a missing or empty `partition`. `signingKeys: false` keeps the keys; the partition named `default` must say which ([guide](docs/guide/partitions.md#purging-a-partition)). |
| `syncMongoOAuthPartitioned(db, options?)`, `oauthPartitionedCollections` | The deployment step and the definitions of the partitioned layout: eight `oauthPartitioned*` collections, the signing keys and `oauthDpopReplay`. Needed only with `partition` |
| `syncMongoOAuth(db, options?)` | The deployment step: the ten collections, their validators and indexes. Answers a `SyncReport` per collection and sends nothing the second time |
| `oauthClients`, `oauthRequests`, `oauthCodes`, `oauthGrants`, `oauthAccessTokens`, `oauthRefreshTokens`, `oauthDeviceAuthorizations`, `oauthEndedSessions`, `oauthDpopReplay`, `oauthSigningKeys`, `oauthCollections`, and `oauthPartitionedDeviceAuthorizations` beside the other `oauthPartitioned*` | The collection definitions, for `@softistx/mongo`'s own `syncAll` |
| `CODE_GRACE_SECONDS`, `CLIENT_GRACE_SECONDS`, `DEVICE_GRACE_SECONDS` | How long a lapsed code, a lapsed metadata client and a lapsed device authorization stay before the TTL monitor drops them: 24 hours |

To sync them with the rest of your collections, import the package before your own `syncAll`: importing registers the ten collections.

```ts
import '@softistx/janus-oauth-mongo'; // registers oauthCollections
import { syncAll } from '@softistx/mongo';

await syncAll(db); // yours and the ten OAuth collections, in one deployment step
```

## Encrypted signing keys

`createMongoSigningKeys` is the `SigningKeyStore` that JWT access tokens
(`accessTokens: { format: 'jwt', keys }`) read their keys from. The master key
is 32 random bytes from your secret manager, passed as a `Uint8Array`:

```ts
import { rotateSigningKeys } from '@softistx/janus-oauth';
import { createMongoSigningKeys } from '@softistx/janus-oauth-mongo';

const encryptionKey = Buffer.from(process.env.JWKS_MASTER_KEY ?? '', 'base64'); // 32 bytes
const keys = createMongoSigningKeys(db, { encryptionKey });

const oauth = createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	accessTokens: { format: 'jwt', keys },
});

// in your scheduled job (hourly is enough)
await rotateSigningKeys(keys, { now: new Date(), lead: '1h', retireAfter: '1h' });
```

Each private JWK is encrypted with a fresh random 12-byte IV, its partition and
`kid` bound as additional data; the public JWK stays readable, since the JWKS
publishes it. A key that does not decrypt makes the call throw `StoreFailure`,
never answer `[]`. `promote` runs in a transaction, as a refresh rotation does.
`createMongoSigningKeys` throws a `TypeError` at wiring when `encryptionKey` is
not a 32-byte `Uint8Array`, or a list that is empty, holds a key of another
length, or holds the same key twice.

### Rotating the master key

`encryptionKey` also takes a list: the first key seals every new record and any
key of the list opens one. Both keys are 32 random bytes from your secret
manager, decoded as above. While instances roll out, they run different
versions of the list, and an instance on `oldKey` alone cannot open a record
another instance sealed under `newKey`. So the order matters:

```ts
import {
	createMongoSigningKeys,
	resealMongoSigningKeys,
} from '@softistx/janus-oauth-mongo';

const oldKey = Buffer.from(process.env.JWKS_MASTER_KEY ?? '', 'base64');
const newKey = Buffer.from(process.env.JWKS_MASTER_KEY_NEXT ?? '', 'base64');
const partition = 'default'; // the store's own, one run per partition

// 1. Deploy [oldKey, newKey]: the old key still seals, the new one already opens.
// 2. Once every instance runs it, deploy [newKey, oldKey]: the new key seals.
const encryptionKey = [newKey, oldKey];
const keys = createMongoSigningKeys(db, { encryptionKey, partition });

// 3. Re-seal what is still under the old key, from a script or a job.
const { resealed, skipped } = await resealMongoSigningKeys(db, {
	encryptionKey,
	partition,
});

// 4. When a run answers resealed: 0 and skipped: 0, deploy `encryptionKey: newKey` alone.
```

`resealMongoSigningKeys` reads every key of the partition, published or not,
and rewrites only the ones sealed under a later key. A record changed by
someone else meanwhile is left alone and counted in `skipped`: run again. A
record no key opens stops the run (`StoreFailure`), the records before it stay
resealed and the ones after it wait for the next run. Dropping `oldKey` before
the last run leaves records unreadable: `findKeys` throws `StoreFailure`.

## Traps

**Run `syncMongoOAuth` (or `syncMongoOAuthPartitioned`) before deploying a version that stores authorization details.** Seven validators gain the `authorizationDetails` field (and clients `authorizationDetailsTypes`), and a write that carries one is refused with code 121 until the sync has run. No data migration ([wiring](docs/guide/wiring.md)).

**The DPoP replay cache reads two clocks.** `createMongoDPoPReplayCache` decides that a spent key has lapsed with the application's clock (`clock`), while the server's TTL monitor reaps documents on its own clock: keep the instances' clocks in sync.

**Losing the master key.** Encrypted keys become unreadable and
`findCurrentKey` (signing) and `findKeys` (rotation) throw `StoreFailure`: the
server can no longer sign. `findPublicKeys` reads the public fields only and
never decrypts, so verifying tokens and serving the JWKS keep working while you
recover.
Keep the master key in a secret manager, never in the repository, and back it up
apart from the database. To recover, point a new store at an empty `partition`
(or drop the documents) and let `rotateSigningKeys` create new keys; tokens signed
by the lost keys stop verifying once the JWKS no longer lists them. Changing the
master key you still hold is not a loss: see [rotating the master key](#rotating-the-master-key).

**Run `syncMongoOAuth` before the first `client_credentials` client.** The `oauthClients` validator of an older sync does not list `client_credentials` in `grantTypes` and does not know `allowedScopes` or `defaultScopes`: the write fails with code 121 (a `StoreFailure`). The new fields are optional, so no data is migrated and existing clients read back unchanged.

**Run `syncMongoOAuth` before enabling the device grant.** The `oauthClients` `$jsonSchema` that older syncs wrote lists the `grantTypes` it accepts and refuses the device URN with code 121; the write becomes a `StoreFailure`, and a device client cannot be created. Until the sync has run, the device collection also has no TTL index, so lapsed device authorizations stay. After that the TTL drops a record 24 h after its expiry: a replay of a dropped code answers `invalid_grant` without revoking the grant. `revokeGrant`, `revokeUserGrants`, `revokeClientGrants` and `revokeGrantsByResource` also spend the approved device authorizations they cover (status `denied`, so a poll answers `access_denied`); the `userId`, `clientId` and `grantId` indexes that `syncMongoOAuth` creates serve them, so run the sync after upgrading. The revokes spend held approvals: a held code then polls `access_denied`.

**MongoDB must be a replica set or a sharded cluster.** A refresh-token
rotation is a transaction; on a standalone `mongod` it fails the first time a
client refreshes, not at wiring.

**Sync is a deployment step.** `syncMongoOAuth` needs the `dbAdmin` role and runs
before the first request, never per request. Without it the collections have no
validators, no TTL index and no unique index on a grant's `(userId, clientId,
resource)`, and the store still starts: two concurrent approvals could then
write two grants. Or let your own `syncAll(db)` do it, as above.

**A TTL index is hygiene, not expiry.** MongoDB's monitor runs about every minute,
so a lapsed record can be read for that long; the server compares `expiresAt`
itself. A metadata client stays 24 hours past `expiresAt`, and a failed refetch is
`invalid_client`, never an answer from the stale copy.

**Grants never expire.** They are what a user allowed, and only a revocation or
`deleteUserGrants` removes one; there is no `deleteExpiredOAuthRecords`.

**Bound grants** (`listBoundGrants`, for `@softistx/janus-oauth`'s `approve(…, { bound })`) are implemented: grants carry an optional `bound: { type, id }`, read through a new partial index `bound` on `{ 'bound.type', 'bound.id', _id }` (only grants with a bound are in it; partition-prefixed in the partitioned layout). **Run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) after upgrading** **before deploying**: the validator an earlier version wrote refuses a grant with a `bound` (`Document failed validation`, code 121, surfaced as `STORE_FAILED`), and the sync both replaces it and creates the index.

**Grants of a session** (`listGrantsBySid`, to name the clients of a `sid` for back-channel logout) is implemented over the access and refresh tokens, which carry the `sid`, through a new partial `sid` index on both token collections (only tokens with a `sid` are in it; partition-prefixed in the partitioned layout): run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) after upgrading.

**Listing by client** (`listClients`, `listClientGrants`, `revokeClientGrants`) is implemented, with a new `clientId` index on grants and tokens: run `syncMongoOAuth(db)` after upgrading.

**Ending a session** (`revokeSession`, `isSessionRevoked`, for `@softistx/janus-oauth`'s `oauth.revokeSession(sid)`) is implemented: a tombstone in `oauthEndedSessions` (`oauthPartitionedEndedSessions` with partitions), written before the sweep, then the session's unconsumed codes are deleted, its approved device authorizations denied and its tokens revoked. It is not a transaction, and grants are left as they are. Run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) after upgrading: it creates the collection, its TTL index and a partial `sid` index on codes and device authorizations.

**Revoking one sign-in** (`revokeTokenChain`): revoking a refresh token ends one sign-in and not the whole grant. Both token collections gain the optional `chainId` field; no index and no data migration, but **run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` with partitions) before deploying**: the earlier validators refuse the field (code 121), so every code exchange would fail. Tokens stored before it read back without a `chainId`, and revoking such a refresh token revokes the whole grant. A token an instance of the older version rotates during a rolling deploy has none either: revoking an earlier token of that sign-in does not reach it.

**A grace for concurrent refreshes** (`claimRefreshReuse`, for `@softistx/janus-oauth`'s `lifetimes.refreshReuseGrace`) is implemented: one conditional update counts the tolerated uses of a spent refresh token, in the optional `toleratedUses` field of its document. No data migration. Run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) before turning the option on: the earlier validator refuses the field.

**Undoing an approval** (`withdrawApproval`, `restoreGrant`, for `@softistx/janus-oauth`'s `oauth.grants.undoApproval`) is implemented: each is one conditional write on the grant, code or device collection, inside the store's partition when it has one. No new field or index, so nothing to sync.

**Counting clients** (`countClients`) is implemented: one `countDocuments`, inside the store's partition when it has one, on a new `source` index of the clients collection (`{ partition, source }` in the partitioned layout). Run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) after upgrading to create it; until then the count is right but scans the collection.

```ts
const store = createMongoOAuth(db, { partition: 'issuer-a' });
const oauth = createOAuthServer({ store, /* … */ });
const used = await oauth.grants.countClients({ source: 'registered' }); // that partition's registered clients
const all = await store.countClients?.(); // on the store itself: optional on the port, hence `?.`
```

**Partitions are a different layout** ([guide](docs/guide/partitions.md#traps)):
`createMongoOAuth(db, { partition })` reads and writes the `oauthPartitioned*`
collections, never the default ones, so turning it on over a database that
holds records starts with none: migrate them first. Run
`syncMongoOAuthPartitioned(db)`, not only `syncMongoOAuth`, or the unique grant
index and the validators are missing. A partition is a name you choose: two
issuers that share one share every record, so derive it from the issuer, not
from the request.

**A secret is never in the database.** Every `_id` of a code or a token is its
`sha256`; a dump cannot be replayed, and a record cannot be turned back into a
token.

## Documentation

- [Guides](docs/README.md) — wiring, what the database holds, atomicity
- [Partitions](docs/guide/partitions.md) — several issuers in one database, and the migration
- [Troubleshooting](docs/troubleshooting.md) — by the message you see
- [Roadmap](docs/roadmap.md) — what is next, and what is not planned

## Type safety, counted

**Fifteen plausible mistakes, fifteen refused at compile time.**
`test/types/refusals.ts` holds one `@ts-expect-error` per mistake, beside the
wiring that must keep compiling (`createMongoOAuth(db)` as the `store` of
`createOAuthServer`, `syncMongoOAuth(db)`): a `MongoClient` where a `Db` is
wanted, for the store and for the sync, no database at all, reading collections
off the store, a connection URI instead of a `Db`, `createMongoSigningKeys` with no options, an `encryptionKey` given as a string, and a `partition` that is a number or `null`, a purge with no options or no `partition`, and the keyring: a list of strings for either function, and `resealMongoSigningKeys` with no options or a string.

## Licence

MIT
