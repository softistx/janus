# Troubleshooting `@softistx/janus-oauth-mongo`

Installing `@softistx/janus*` fails with a 401 or 404? See
[the install entry](https://github.com/softistx/janus/blob/develop/packages/janus/docs/troubleshooting.md#installing-softistx-packages).

Each entry is headed by the text you see. This adapter defines no error class;
it throws `@softistx/janus`'s `StoreFailure`, with `operation` the method and
`cause` the driver's error.

## Index

- [`STORE_FAILED`: `oauthStore.<method>: the store could not answer`](#store_failed-oauthstoremethod-the-store-could-not-answer)
- [`STORE_FAILED` on `rotateRefreshToken`: `Transaction numbers are only allowed on a replica set member or mongos`](#store_failed-on-rotaterefreshtoken-transaction-numbers-are-only-allowed-on-a-replica-set-member-or-mongos)
- [`STORE_FAILED`: `a duplicate key on … which this adapter never writes on purpose`](#store_failed-a-duplicate-key-on--which-this-adapter-never-writes-on-purpose)
- [`Document failed validation` (code 121)](#document-failed-validation-code-121)
- [`the Mongo OAuth store holds authorization details that are not a JSON list of objects`](#the-mongo-oauth-store-holds-authorization-details-that-are-not-a-json-list-of-objects)
- [`createMongoOAuth: pass the Db your app opened with @softistx/mongo (got undefined)`](#createmongooauth-pass-the-db-your-app-opened-with-softistxmongo-got-undefined)
- [`createMongoOAuth: partition must be a non-empty string`](#createmongooauth-partition-must-be-a-non-empty-string) and [`a stored _id does not belong to this partition`](#store_failed-a-stored-_id-does-not-belong-to-this-partition)
- [`purgeMongoOAuthPartition: partition must be a non-empty string`](#purgemongooauthpartition-partition-must-be-a-non-empty-string) and the `default` partition's signing keys
- [`purgeMongoOAuthPartition: signingKeys is a boolean`](#purgemongooauthpartition-signingkeys-is-a-boolean)
- [`purgeMongoOAuthPartition: pass the Db your app opened with @softistx/mongo (got undefined)`](#purgemongooauthpartition-pass-the-db-your-app-opened-with-softistxmongo-got-undefined)
- [`purgeMongoOAuthPartition: pass { partition }`](#purgemongooauthpartition-pass--partition-)
- [`STORE_FAILED` after repeated `TransientTransactionError`](#store_failed-after-repeated-transienttransactionerror)
- [`not authorized on <db> to execute command` from `syncMongoOAuth`](#not-authorized-on-db-to-execute-command-from-syncmongooauth)
- [`STORE_FAILED` on `findKeys` or `findCurrentKey`: the signing keys do not decrypt](#store_failed-on-findkeys-or-findcurrentkey-the-signing-keys-do-not-decrypt)
- [`createMongoSigningKeys: encryptionKey must be …` and `resealMongoSigningKeys: encryptionKey must be …`](#createmongosigningkeys-encryptionkey-must-be--and-resealmongosigningkeys-encryptionkey-must-be-)
- [`listBoundGrants` is slow, or the `bound` index is missing](#listboundgrants-is-slow-or-the-bound-index-is-missing)
- [`listGrantsBySid` is slow, or the `sid` index is missing](#listgrantsbysid-is-slow-or-the-sid-index-is-missing)
- [`revokeSession` fails or is slow after upgrading](#revokesession-fails-or-is-slow-after-upgrading)
- [`countClients` is slow, or the `source` index is missing](#countclients-is-slow-or-the-source-index-is-missing)
- [A lapsed code or token is still found](#a-lapsed-code-or-token-is-still-found)

---

### `STORE_FAILED`: `oauthStore.<method>: the store could not answer`

**When:** MongoDB is unreachable, a primary is stepping down, or a command is refused.

**Why:** the driver rejected the call. The adapter never turns that into an absence, so the server refuses the request instead of treating a client or a token as unknown.

**Fix:** read `error.cause` for the driver's message. A refused connection or a missing role is the deployment's; retrying later is safe, since every method is idempotent or atomic.

### `STORE_FAILED` on `rotateRefreshToken`: `Transaction numbers are only allowed on a replica set member or mongos`

**When:** the first refresh on a standalone `mongod`.

**Why:** the rotation is a transaction, which MongoDB runs on a replica set or a sharded cluster only.

**Fix:** run a replica set, a single-node one included, and put `?replicaSet=rs0` in the connection string:

```sh
mongod --replSet rs0 --bind_ip localhost --dbpath ./data &
mongosh --eval 'rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "localhost:27017" }] })'
```

```ts
// mongodb://localhost:27017/app?replicaSet=rs0
```

Every other method works on a standalone server; only the refresh rotation needs the transaction.

### `STORE_FAILED`: `a duplicate key on … which this adapter never writes on purpose`

The full text is `oauthStore.<method>: a duplicate key on <index keys>, which this adapter never writes on purpose`.

**When:** an insert is refused by an index other than `_id`, or two grants collide on a different key.

**Why:** an index someone added by hand, or a database `syncMongoOAuth` did not shape, is stricter than the port.

**Fix:** list the indexes (`db.oauthGrants.getIndexes()`), drop the extra one, and run `syncMongoOAuth(db, { dropUnknownIndexes: true })` to see what else differs.

### `Document failed validation` (code 121)

**When:** a write after upgrading this package.

**Why:** the collection's `$jsonSchema` validator is older than the code.

**Fix:** run `syncMongoOAuth(db)` before deploying the new code. With authorization details the failing write is the first one that carries `authorizationDetails` or `authorizationDetailsTypes`: seven validators changed (`oauthClients` for `authorizationDetailsTypes`, then `oauthRequests`, `oauthCodes`, `oauthGrants`, both token collections and `oauthDeviceAuthorizations` for `authorizationDetails`). With DPoP the failing write is the first one that carries `jkt`, `dpopJkt` or `dpopBoundAccessTokens`: four validators changed (`oauthClients.dpopBoundAccessTokens`, `dpopJkt` on `oauthRequests` and `oauthCodes`, `jkt` on both token collections), and `oauthDpopReplay` did not exist. The replay cache's `spend` then answers a `StoreFailure`. With client credentials the failing write is the first client with `client_credentials` in `grantTypes`, or with `allowedScopes` or `defaultScopes`: only the `oauthClients` validator changed, and no data needs migrating. With RP-Initiated Logout the failing write is the first client with `postLogoutRedirectUris`: only the `oauthClients` validator changed, and no data needs migrating. With Back-Channel Logout the failing write is the first client with `backchannelLogoutUri` or `backchannelLogoutSessionRequired`: only the `oauthClients` validator changed, and no data needs migrating. With token exchange the failing write is the first client with the token-exchange URN in `grantTypes`, or the first delegated access token (`actor`): the `oauthClients` and access-token validators changed. With `lifetimes.refreshReuseGrace` the failing write is the first tolerated reuse, which counts in `toleratedUses`: only the refresh-token validator changed, and no data needs migrating. That refresh fails with a `StoreFailure` and issues nothing.

**Rolling back** to a version whose validators predate `toleratedUses`, after `lifetimes.refreshReuseGrace` was used: keep the newer validators (do not run the older `syncMongoOAuth`), or first remove the field with `db.oauthRefreshTokens.updateMany({ toleratedUses: { $exists: true } }, { $unset: { toleratedUses: '' } })`. Otherwise revoking a grant that holds such a token fails with a `StoreFailure` until that document expires: the grant and its access tokens are marked revoked, but the sweep of its refresh tokens and device codes stops there.

### `the Mongo OAuth store holds authorization details that are not a JSON list of objects`

**When:** a read of a request, code, grant, token or device authorization throws this `TypeError`.

**Why:** the stored `authorizationDetails` is one canonical JSON string the store wrote itself. A hand-edited document, or a writer other than the store, left something that is not a JSON list of objects. The store refuses to answer it as absent, which would turn a transaction-scoped grant into a broader one. The message never includes the value.

**Fix:** for a grant, revoke it (`oauth.grants.revoke`, `revokeAll` or `revokeForClient` still work, and `oauth.grants.list` marks it `detailsUnreadable: true`), then let the user consent again. Otherwise repair the field to a JSON list of objects, or remove it from that document (`$unset: { authorizationDetails: '' }`). `grants.listForClient` and `grants.listBound` list it the same way.

### `createMongoOAuth: pass the Db your app opened with @softistx/mongo (got undefined)`

**When:** `createMongoOAuth(db)` is called with `undefined`, `null` or any value that is not a `Db` (the message ends in `got undefined`, `got null` or the type of any other non-Db, e.g. `got string`: the type is reported, never the value), typically a JS caller or an `as any` before the client connected.

**Why:** the store takes a `Db`, not a URL or a client; a missing `db` (and `options` that are not an object, `createMongoOAuth: options must be an object`) is refused at once with a `TypeError` before any collection is touched.

**Fix:**

```ts
import { createMongoOAuth } from '@softistx/janus-oauth-mongo';

const store = createMongoOAuth(client.db('app')); // a Db from a connected client
```

### `createMongoOAuth: partition must be a non-empty string`

**When:** `createMongoOAuth(db, { partition })` with a `partition` key that is not a non-empty string: an empty string, a number, `null` or `undefined`. Leaving the key out is the default layout; a present key must be a name.

**Why:** the partition is the first part of every key and of every index of the partitioned layout; an empty or non-string one would put two issuers in the same keyspace. It is refused at wiring, before any collection is touched. Leave `partition` out to keep the default layout.

**Fix:**

```ts
const store = createMongoOAuth(db, { partition: tenant.issuer }); // a non-empty string you derive from the issuer
```

### `STORE_FAILED`: `a stored _id does not belong to this partition`

**When:** a read in a partitioned store (`oauthStore.<method>: the store could not answer`, with this as the `cause`).

**Why:** a document in an `oauthPartitioned*` collection has an `_id` that is not `JSON.stringify([partition, id])` for the store's partition, so it was not written by this adapter: a hand edit, or a migration that copied the default `_id` unchanged. The store refuses to guess.

**Fix:** rewrite the `_id` (and set `partition`) as `docs/guide/partitions.md` shows, or remove the document.

### `purgeMongoOAuthPartition: partition must be a non-empty string`

**When:** `purgeMongoOAuthPartition(db, { partition })` with a `partition` that is missing, empty or not a string, or with `partition: 'default'` and no `signingKeys` choice (`purgeMongoOAuthPartition: the signing keys of the partition 'default' are also those of an unpartitioned deployment ...`). The same text, with its own prefix, is thrown by `createMongoOAuth` and `createMongoSigningKeys` for an empty or non-string `partition` (see their entries above); `createMongoSigningKeys` reads `undefined` or `null` as `default`, so it throws only for a present value that is not a non-empty string.

**Why:** the purge is destructive and cannot be undone, so it deletes nothing unless it knows exactly what to delete: there is no "purge everything". The name `default` is also where `createMongoSigningKeys(db)` keeps the keys of an unpartitioned deployment, so deleting them is said explicitly.

**Fix:**

```ts
await purgeMongoOAuthPartition(db, { partition: tenant.issuer }); // a non-empty string
await purgeMongoOAuthPartition(db, { partition: 'default', signingKeys: false }); // keep the shared keys
```

### `purgeMongoOAuthPartition: signingKeys is a boolean`

**When:** `purgeMongoOAuthPartition(db, { partition, signingKeys })` with a `signingKeys` that is present and not a boolean: a string such as `'false'`, a number, or `null`. Leaving the key out, or passing `undefined`, keeps the default (`true`, delete the keys).

**Why:** `signingKeys` decides whether the partition's signing keys are destroyed, which cannot be undone. A value that is neither `true` nor `false` is refused before any I/O rather than read as one of them: `'false'` is truthy, so reading it would delete the keys the caller meant to keep.

**Fix:**

```ts
await purgeMongoOAuthPartition(db, { partition: tenant.issuer }); // deletes the signing keys too
await purgeMongoOAuthPartition(db, { partition: tenant.issuer, signingKeys: false }); // keeps them
```

### `purgeMongoOAuthPartition: pass the Db your app opened with @softistx/mongo (got undefined)`

**When:** `purgeMongoOAuthPartition(db, { partition })` with a first argument that is `undefined` or `null` (the message ends in `got undefined`, `got null` or the type of any other non-Db, e.g. `got string`: the type is reported, never the value): a `db` read before the client connected, or a JS caller.

**Why:** the purge takes the `Db` your app opened, the one `createMongoOAuth` and `createMongoSigningKeys` were built on; without one there is nothing to delete from, and it is refused with a `TypeError` before any I/O.

**Fix:**

```ts
import { purgeMongoOAuthPartition } from '@softistx/janus-oauth-mongo';

const db = client.db('app'); // a Db from a connected client
await purgeMongoOAuthPartition(db, { partition: tenant.issuer });
```

### `purgeMongoOAuthPartition: pass { partition }`

**When:** the options are missing or not an object: `purgeMongoOAuthPartition(db)`, or the `Db` left out so the options land in its place, `purgeMongoOAuthPartition({ partition: 'issuer-a' })`.

**Why:** the purge is destructive and cannot be undone, so it never falls back to a default: with no options there is no partition to empty, and there is no "purge everything".

**Fix:** pass the `Db` first and name the partition:

```ts
await purgeMongoOAuthPartition(db, { partition: tenant.issuer });
```

### `STORE_FAILED` after repeated `TransientTransactionError`

**When:** many refreshes of the same grant at once.

**Why:** concurrent rotations conflict; the adapter retries a transaction five times, then gives up rather than hang as the driver's `withTransaction` can for 120 seconds. `error.cause` is the last conflict.

**Fix:** the client may retry the refresh; a rotation that lost the race is answered as a replay by the server, which is the intended outcome.

### `not authorized on <db> to execute command` from `syncMongoOAuth`

**When:** the deployment step, or a request that created the collections itself.

**Why:** creating collections, validators and indexes needs the `dbAdmin` role; the store never creates them at request time.

**Fix:**

```ts
import { syncMongoOAuth } from '@softistx/janus-oauth-mongo';

await syncMongoOAuth(db); // with a deployment user holding dbAdmin
```

### `listBoundGrants` is slow, or the `bound` index is missing

**When:** after upgrading, `oauth.grants.listBound(bound)` takes long on a large `oauthGrants` collection, or `syncMongoOAuth` reports a created index named `bound`; or the first `approve(…, { bound })` fails with `STORE_FAILED` / `Document failed validation` (code 121); or saving a client with `requirePushedAuthorizationRequests` fails the same way.

**Why:** the `bound` index (partial, on `bound.type`, `bound.id`, `_id`) is created by the sync, not by the store; until it runs, the listing scans the collection. The validator an earlier version wrote also has no `bound` field and refuses extra fields, so a bound grant fails validation, and a client with `requirePushedAuthorizationRequests` or `postLogoutRedirectUris` too, since the `oauthClients` validator does not list it (see [Document failed validation](#document-failed-validation-code-121)). Grants bound to none are not in the index.

**Fix:**

```ts
await syncMongoOAuth(db); // or syncMongoOAuthPartitioned(db) with partitions
```

### `listGrantsBySid` is slow, or the `sid` index is missing

**When:** after upgrading, `store.listGrantsBySid(sid, now)` takes long on large token collections, or `syncMongoOAuth` reports a created index named `sid`.

**Why:** the `sid` index (partial, on `sid`, in `oauthAccessTokens` and `oauthRefreshTokens`) is created by the sync, not by the store; until it runs, the answer is right but scans both collections. Tokens issued under no session are not in it.

**Fix:**

```ts
await syncMongoOAuth(db); // or syncMongoOAuthPartitioned(db) with partitions
```

### The code exchange fails with `Document failed validation` after upgrading

**When:** every code or device exchange answers a `StoreFailure` on `insertAccessToken`, with code 121 as its cause.

**Why:** tokens now carry `chainId`, and the validators written by an earlier sync refuse the field.

**Fix:** sync before (or as part of) the deployment:

```ts
await syncMongoOAuth(db); // or syncMongoOAuthPartitioned(db) with partitions
```

The same failure comes back when an older version's `syncMongoOAuth` runs after
it, since that sync puts the old validator back. Do not run it while instances of
the new version serve, and after a rollback ends run the new sync again.

### `revokeSession` fails or is slow after upgrading

**When:** `oauth.revokeSession(sid)` takes long on large collections, or `syncMongoOAuth` reports a created `oauthEndedSessions` collection or `sid` indexes on codes and device authorizations.

**Why:** the collection of ended sessions, its TTL index and the partial `sid` indexes are created by the sync, not by the store. Until it runs, ending a session still works, but it scans the codes and device authorizations, and the tombstones are never dropped.

**Fix:**

```ts
await syncMongoOAuth(db); // or syncMongoOAuthPartitioned(db) with partitions
```

### `countClients` is slow, or the `source` index is missing

**When:** after upgrading, `oauth.grants.countClients({ source })` (or the store's own `countClients`) takes long on a large clients collection, or `syncMongoOAuth` reports a created index named `source`.

**Why:** the `source` index (`{ source }`, or `{ partition, source }` in the partitioned layout) is created by the sync, not by the store; until it runs, the count is right but scans the collection.

**Fix:**

```ts
await syncMongoOAuth(db); // or syncMongoOAuthPartitioned(db) with partitions
```

A `source` other than `'registered'` or `'metadata'` is a `TypeError` (`source must be 'registered' or 'metadata'`), not a `StoreFailure`: see [`@softistx/janus-oauth`'s entry](https://github.com/softistx/janus/blob/develop/packages/janus-oauth/docs/troubleshooting.md#typeerror-the-store-has-no-countclients-method--source-must-be-registered-or-metadata).

### A lapsed code or token is still found

**Why:** the TTL monitor runs about every 60 seconds, and codes and metadata clients keep a 24 hour grace on purpose. This is the port's rule 3.

**Fix:** none needed. The server compares `expiresAt`; do not read the collections directly to decide validity.

### `STORE_FAILED` on `findKeys` or `findCurrentKey`: the signing keys do not decrypt

**When:** `findCurrentKey` (every JWT sign; it decrypts the current key only) or `findKeys` (`rotateSigningKeys`; the JWKS and token verification read `findPublicKeys`, which does not decrypt) throws `signingKeys.findCurrentKey: the store could not answer` (or `signingKeys.findKeys: …`), `error.cause` typically an `OperationError` (a corrupt payload can surface as a `SyntaxError`).

**Why:** the stored private JWKs were encrypted under another `encryptionKey` (lost, rotated without keeping the old key in the list, or set wrong in this environment), or a document was copied to another `partition`. A key that is not `current` never stops signing; only `rotateSigningKeys` reads it.

**Fix:** restore the master key that sealed them, or keep it in the list (`encryptionKey: [newKey, oldKey]`) and run `resealMongoSigningKeys`. If it is lost, use a new `partition` (or delete the `oauthSigningKeys` documents) and run `rotateSigningKeys`; it creates new keys. Tokens signed by the old keys stop verifying.

### `createMongoSigningKeys: encryptionKey must be …` and `resealMongoSigningKeys: encryptionKey must be …`

**When:** wiring (`resealMongoSigningKeys` throws the same, under its own name). The full texts are `encryptionKey must be a Uint8Array of 32 bytes (got <type>)` and `encryptionKey must be 32 bytes for AES-256-GCM (got <n>)`; in a list the key is named `encryptionKey[<i>]`. Two more are about a list: `encryptionKey must hold at least one key (got an empty list)` and `encryptionKey[<i>] is the same key as encryptionKey[<j>]`. A `StoreFailure` `signingKeys.reseal: the store could not answer` is the other side: a record no key of the list opens (see the entry above). `partition must be a non-empty string` is the same kind of wiring error, and `createMongoSigningKeys: pass the Db your app opened with @softistx/mongo` is the Db error of the entry above, which `createMongoSigningKeys` throws too.

**Why:** AES-256-GCM takes exactly 32 bytes, as a `Uint8Array`; a string, or a base64 value not decoded, is refused.

**Fix:** `Buffer.from(process.env.JWKS_MASTER_KEY ?? '', 'base64')` of 32 random bytes (`openssl rand -base64 32`). In a keyring, list each key once and put at least the new key in: `[newKey, oldKey]`.
