# Roadmap

Where `@softistx/janus-oauth-mongo` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

Nothing is under way.

## Next

Nothing yet.

## Later

Nothing yet.

## Not planned

- **Standalone `mongod` without transactions.** A rotation is all or nothing,
  which takes a transaction; a fallback ordering of writes would leave a
  client locked out when the process died half-way.
- **Error classes of its own.** The store throws `@softistx/janus`'s `StoreFailure`.

## Shipped

- **Revoking one sign-in** (next minor): the store implements the optional `revokeTokenChain` of `@softistx/janus-oauth`, so revoking a refresh token ends that sign-in's tokens only. Both token collections gain `chainId`: run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) before deploying. No data migration. [#1252](https://github.com/softistx/janus/issues/1252)
- **A grace for concurrent refreshes** (next minor) — the store implements the optional `claimRefreshReuse` of `@softistx/janus-oauth`, one conditional update, so `lifetimes.refreshReuseGrace` can be turned on. No data migration; run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) first. [#1246](https://github.com/softistx/janus/issues/1246)
- **Ending a session** (next minor) — the store implements the optional `revokeSession` and `isSessionRevoked` of `@softistx/janus-oauth`, for `oauth.revokeSession(sid)`: a tombstone first, then the session's codes, device approvals and tokens. Run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`): one new collection and two new indexes. [#1201](https://github.com/softistx/janus/issues/1201)
- **Ending a grant that cannot be fully read** (next patch) — hardening: revoking and listing a grant no longer decode its stored authorization details into a failure. No migration. [#1239](https://github.com/softistx/janus/issues/1239)
- **Undoing an approval** (next minor) — the store implements the optional `withdrawApproval` and `restoreGrant` of `@softistx/janus-oauth`, each a conditional write, for `oauth.grants.undoApproval`. No migration and no sync. [#1233](https://github.com/softistx/janus/issues/1233)
- **Client credentials** (next minor) — the clients collections keep the optional `allowedScopes` and `defaultScopes` of a client for `@softistx/janus-oauth`'s client credentials grant, and the client validator accepts `client_credentials` in `grantTypes`; the store passes the new `clients.credentialScopesRoundTrip` case. Additive: run `syncMongoOAuth(db)` before the first such client; no data migration.
- **Counting clients** — the store implements `countClients({ source? })` for `@softistx/janus-oauth`'s `oauth.grants.countClients`: one `countDocuments` inside the store's partition, on a new `source` index of the clients collections (partition-prefixed in the partitioned layout). Run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) after upgrading to create the index. [#972](https://github.com/softistx/janus/issues/972)
- **Authorization details** (0.17.0) — the collections keep RFC 9396 `authorizationDetails` (a canonical JSON string on requests, codes, grants, tokens and device authorizations) and the clients' `authorizationDetailsTypes`, for `@softistx/janus-oauth` 0.20.0. The validators change: run `syncMongoOAuth(db)` before deploying. No data migration. [#508](https://github.com/softistx/janus/issues/508)
- **Token exchange** (0.16.0) — the access-token collections persist the optional `actor` of a delegated token (RFC 8693), and the client validator accepts the token-exchange grant type; the store passes the new `tokens.actor` and `grants.revokeClientForeign` cases. Run `syncMongoOAuth(db)` before deploying. [#507](https://github.com/softistx/janus/issues/507)
- **DPoP** (0.15.0) — the collections persist the optional `jkt`, `dpopJkt` and `dpopBoundAccessTokens` fields, and `createMongoDPoPReplayCache(db)` is the `DPoPReplayCache` of `@softistx/janus-oauth`, in the new TTL collection `oauthDpopReplay` (atomic upsert on a unique `_id`). Four validators change: run `syncMongoOAuth(db)` before deploying. [#506](https://github.com/softistx/janus/issues/506)
- **Device authorizations** (0.13.0) — the store implements the `device` capability of `@softistx/janus-oauth` for the RFC 8628 grant: the `oauthDeviceAuthorizations` collection (and its partitioned twin), `DEVICE_GRACE_SECONDS`, and a `deviceAuthorizations` count in the purge result. Run `syncMongoOAuth(db)` before deploying. [#500](https://github.com/softistx/janus/issues/500)
- **Bound grants** (0.12.0) — the store implements `listBoundGrants` for `@softistx/janus-oauth`'s `approve(…, { bound })`: an optional `bound` on grants and a partial `bound` index (partition-prefixed in the partitioned layout). Run `syncMongoOAuth(db)` before deploying.
- **Rotating the signing-key master key** (0.11.0) — `createMongoSigningKeys` takes `encryptionKey` as a list (the first key seals, any opens), and `resealMongoSigningKeys(db, { encryptionKey, partition? })` re-encrypts the stored keys under the first one, so the old key can be dropped without losing the keys. [#654](https://github.com/softistx/janus/issues/654)
- **Purging a partition** (0.10.0) — `purgeMongoOAuthPartition(db, { partition, signingKeys? })` deletes every client, request, code, grant, token and signing key of one partition, for the day an issuer is deleted for good, and answers the count per collection. Destructive and not undoable, but idempotent; it refuses a missing or empty `partition` and never touches the default layout or another partition. For the `default` partition, say `signingKeys: true` or `false`, since its keys are also those of an unpartitioned deployment.
- **Listing clients and grants by client** (0.9.0) — the store implements `listClients`, `listClientGrants` and `revokeClientGrants` for `@softistx/janus-oauth`'s admin methods, with a `clientId` index on grants, access tokens and refresh tokens: run `syncMongoOAuth(db)` before deploying. [#706](https://github.com/softistx/janus/issues/706)
- **One decryption per signed token** (0.8.0) — `createMongoSigningKeys` implements `findCurrentKey`: one indexed `findOne` on the `current` key, decrypting that record only, where signing used to decrypt every published key. Needs `@softistx/janus-oauth` with the same change. [#631](https://github.com/softistx/janus/issues/631)
- **Authentication hints on requests** — the `oauthRequests` collections persist the optional `acrValues`, `maxAge`, `prompt` and `loginHint` of a pending request. Optional: existing documents read back unchanged; run `syncMongoOAuth` to update the validators. [#892](https://github.com/softistx/janus/issues/892)
- **OpenID Connect fields** (0.7.0) — the collections persist the optional `nonce`, `authTime`, `amr` and `acr` of requests, codes and tokens, and a client's `tokenEndpointAuthMethod` and `secretHash`, for `@softistx/janus-oauth`'s OpenID Connect hooks. Optional in every schema: existing documents read back unchanged. [#502](https://github.com/softistx/janus/issues/502), [#556](https://github.com/softistx/janus/issues/556)
- **Partitions for several issuers** (0.6.0) — `createMongoOAuth(db, { partition })` keeps one store per issuer in one database, with partition-scoped keys and indexes in every collection; opt-in, and the default layout is unchanged. [#503](https://github.com/softistx/janus/issues/503), [#555](https://github.com/softistx/janus/issues/555)
- **Encrypted signing-key store** (0.5.0) — `createMongoSigningKeys(db, { encryptionKey })`, the `SigningKeyStore` for JWT access tokens, with the private JWKs encrypted at rest (AES-256-GCM). [#504](https://github.com/softistx/janus/issues/504)

Newest first; from the first release on, the package's CHANGELOG holds every one.

- **Moved to `@softistx` on GitHub Packages** (0.3.0) — formerly
  the `@nxgt` scope on npm; same names under the new scope.

- **The first release, v0.1.0.** `createMongoOAuth` and `syncMongoOAuth`, passing the shared conformance suite against a real `mongod`, with atomic spends and a transactional refresh rotation.
