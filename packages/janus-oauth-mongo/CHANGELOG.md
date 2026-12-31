# @nxgt/janus-oauth-mongo

## 0.31.0

### Minor Changes

- [#1255](https://github.com/softistx/janus/pull/1255) [`17745f6`](https://github.com/softistx/janus/commit/17745f6376e73a4bdb31d9c49b5b866f044eed62) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Revoking a refresh token (`/revoke`, RFC 7009) now ends the tokens of **that
  sign-in** only: the access and refresh tokens born of the same code or device
  exchange, their rotations and the tokens exchanged from them. Before, it revoked
  the whole grant, so signing out on one device, or revoking a replaced refresh
  token after a new sign-in, also ended the tokens of the others. A reused refresh
  token, a replayed code, `oauth.grants.revoke` and a narrowing consent still end
  the whole grant.
  
  **Upgrading:** to end every sign-in of a user on a client, call
  `oauth.grants.revoke` instead of `/revoke`. A listener that waited for
  `oauth.grant.revoked` (`reason: 'token'`) now receives it only when the grant has
  no token left, and `oauth.chain.revoked` otherwise. An exhaustive `switch` on
  `OAuthEventType` gains a case. A refresh token issued before the upgrade
  carries no chain: revoking it revokes the whole grant, as before.
  
  **MongoDB: run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) before
  deploying**, or every code exchange fails with `Document failed validation`.
  Both token collections gain the optional `chainId` field; no data migration.
  An older version's `syncMongoOAuth` puts the old validator back: do not run it
  while new instances serve, and after a rollback ends run the new sync again.
  
  While instances of both versions serve the same store, a token an older one
  rotates leaves its chain: revoking an earlier token of that sign-in does not
  reach it (revoking the new one ends the whole grant). Replace every instance
  before relying on the new revocation.
  
  A store of your own keeps working and keeps revoking the whole grant. To opt in,
  keep `chainId` on both token records and add the optional `revokeTokenChain`
  ([store guide](https://github.com/softistx/janus/blob/develop/packages/janus-oauth/docs/guide/store.md#revoking-one-chain-optional-capability)).

### Patch Changes

- Updated dependencies [[`17745f6`](https://github.com/softistx/janus/commit/17745f6376e73a4bdb31d9c49b5b866f044eed62)]:
  - @softistx/janus-oauth@0.42.0

## 0.30.0

### Minor Changes

- [#1247](https://github.com/softistx/janus/pull/1247) [`10629c3`](https://github.com/softistx/janus/commit/10629c3141fd94359287622542e9dbf45a8c3dce) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Implement `claimRefreshReuse`, so `lifetimes.refreshReuseGrace` of
  `@softistx/janus-oauth` works over MongoDB: one conditional update counts the
  tolerated uses of a spent refresh token, in a new optional field of the refresh
  token document. No data migration.
  
  Run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) before turning the
  option on: the validator of an earlier sync refuses the field (code 121), and a
  tolerated refresh then fails with a `StoreFailure`.

### Patch Changes

- [#1249](https://github.com/softistx/janus/pull/1249) [`f72f1ea`](https://github.com/softistx/janus/commit/f72f1eacc6f5171f8e8166fd4159fb3d41e55c5d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The type declarations now resolve under `"moduleResolution": "nodenext"` (and
  `"node16"`) as well as `"bundler"`: their relative imports carry the `.js` Node
  needs. Declaration maps (`.d.ts.map`) no longer ship. The API does not change,
  and there is nothing to adapt.
  
  `@softistx/mail` and `@softistx/telemetry` do not yet ship declarations that
  resolve under `nodenext`: with `janus-mail` or `janus-telemetry`, keep
  `bundler` if `skipLibCheck` is off.
- Updated dependencies [[`f72f1ea`](https://github.com/softistx/janus/commit/f72f1eacc6f5171f8e8166fd4159fb3d41e55c5d), [`186917d`](https://github.com/softistx/janus/commit/186917d7c0a3162ff8d7dd96b9fa98f8d584ee5b)]:
  - @softistx/janus@0.102.1
  - @softistx/janus-oauth@0.41.0

## 0.29.0

### Minor Changes

- [#1242](https://github.com/softistx/janus/pull/1242) [`ed86f1c`](https://github.com/softistx/janus/commit/ed86f1c232e8046bacba8f4686237ade2ad6e565) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `oauth.revokeSession(sid)` ends everything one sign-in session obtained: its
  unconsumed codes, approved device authorizations, access and refresh tokens.
  Grants stay, since the user's other sessions share them. What is being issued
  under an ended session is refused.
  
  A token from the token exchange grant now carries the `sid` of its subject
  token, on the stored record only, so it ends with the session.
  
  A spent refresh token of an ended session is refused without revoking the grant,
  and `oauth.refresh.reused` is emitted with `sessionEnded: true`. A replayed
  consumed authorization code of an ended session still revokes the grant.
  
  The store port gains the optional `sessionRevocation` capability
  (`revokeSession` and `isSessionRevoked`, both or neither), implemented by the
  memory store and by `@softistx/janus-oauth-mongo`, with conformance cases.
  
  With `@softistx/janus-oauth-mongo`, run `syncMongoOAuth(db)` (or
  `syncMongoOAuthPartitioned(db)` with partitions): it creates the
  `oauthEndedSessions` collection and a `sid` index on codes and device
  authorizations. `purgeMongoOAuthPartition` also answers `endedSessions`.

### Patch Changes

- Updated dependencies [[`ed86f1c`](https://github.com/softistx/janus/commit/ed86f1c232e8046bacba8f4686237ade2ad6e565), [`ed86f1c`](https://github.com/softistx/janus/commit/ed86f1c232e8046bacba8f4686237ade2ad6e565)]:
  - @softistx/janus-oauth@0.40.0

## 0.28.1

### Patch Changes

- [#1240](https://github.com/softistx/janus/pull/1240) [`aaa4fdc`](https://github.com/softistx/janus/commit/aaa4fdc6318e4990626a32043ed2b22e3405e7b5) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Hardening: a grant whose stored authorization details cannot be read can now be revoked and listed, for a user, a client or a bound object (`detailsUnreadable: true`), and once revoked it no longer stops a new consent. What uses its access still fails.
- Updated dependencies [[`aaa4fdc`](https://github.com/softistx/janus/commit/aaa4fdc6318e4990626a32043ed2b22e3405e7b5)]:
  - @softistx/janus-oauth@0.39.0

## 0.28.0

### Minor Changes

- [#1237](https://github.com/softistx/janus/pull/1237) [`3d443e3`](https://github.com/softistx/janus/commit/3d443e3045712f016561941467350647a0cd03a8) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Hardening: an approval can be taken back. `approve` and `approveDevice` also
  answer a server-side `receipt`, and `oauth.grants.undoApproval(user, receipt)`
  takes back what that one approval gave (`'restored'`, `'revoked'`, `'changed'`
  or `'gone'`), never leaving more access than stood before. New event
  `oauth.grant.restored`, and `oauth.grant.revoked` gains the reason
  `approval.undone`.
  
  With that capability, a consent over a standing grant writes it, or closes it
  to narrow it, only as it was read; a device approval that loses that write is
  refused with `invalid_request` (reason `approval.raced` when its tokens had
  been issued and the grant still stood). After several lost writes in a row, a
  consent inherits no standing detail and sweeps the grant's tokens. A consent
  that asked for no authorization details no longer takes them from a revoked
  grant, with any store.
  
  The store capability is optional (`withdrawApproval`, `restoreGrant`, both or
  neither); the memory and MongoDB stores implement it, with no migration and no
  sync. A store without it behaves as before. A hand-built `OAuthServer` double
  must add the new members: `grants.undoApproval`, and `receipt` in the answers
  of `approve` and `approveDevice`.

### Patch Changes

- Updated dependencies [[`3d443e3`](https://github.com/softistx/janus/commit/3d443e3045712f016561941467350647a0cd03a8)]:
  - @softistx/janus-oauth@0.38.0

## 0.27.4

### Patch Changes

- Updated dependencies [[`7826cf6`](https://github.com/softistx/janus/commit/7826cf6131936746538ae9ee5356f84627a420b6)]:
  - @softistx/janus@0.102.0
  - @softistx/janus-oauth@0.37.3

## 0.27.3

### Patch Changes

- Updated dependencies [[`6337a68`](https://github.com/softistx/janus/commit/6337a68c1ef81392be40f30f8d73f2c866ebe275)]:
  - @softistx/janus@0.101.0
  - @softistx/janus-oauth@0.37.2

## 0.27.2

### Patch Changes

- Updated dependencies [[`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4), [`c21041b`](https://github.com/softistx/janus/commit/c21041b5fd4f89cefd81d4e20ead7445d014658f), [`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4)]:
  - @softistx/janus@0.100.0
  - @softistx/janus-oauth@0.37.1

## 0.27.1

### Patch Changes

- Updated dependencies [[`5a9dcb1`](https://github.com/softistx/janus/commit/5a9dcb115777c98fc1eb4b9c28f29277b4dfe3be)]:
  - @softistx/janus-oauth@0.37.0

## 0.27.0

### Minor Changes

- [#1214](https://github.com/softistx/janus/pull/1214) [`cd3e22d`](https://github.com/softistx/janus/commit/cd3e22d014711cfd7c27f4c52bce1f74dbd71dce) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The `@softistx/mongo` peer floor rises from 0.27.0 to 0.30.1 (peer
  `>=0.30.1 <1`): 0.30.1 is the oldest version registry.npmjs.org holds, so no
  older one could be installed or tested. Upgrade `@softistx/mongo` to 0.30.1 or
  later. No code changes.

## 0.26.0

### Minor Changes

- [`0ec4175`](https://github.com/softistx/janus/commit/0ec417594f4a9b8b2531472aec58ada2c4517a44) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept the MongoDB Node driver 8: the `mongodb` peer is now `>=7.0.0 <9`.
  Driver 7 keeps working.
  
  Driver 8 needs `@softistx/mongo` 0.36.0 or later, the first version that accepts
  it, and Node 22.24 or later. Two things change for your own code on driver 8:
  `bson` 7 values are rejected with `BSONVersionError`, so import `ObjectId` and
  the like from `mongodb`; and `createIndexes` sends every index option to the
  server, so a misspelt one in your own `defineCollection` indexes, ignored
  before, is now refused.

## 0.25.3

### Patch Changes

- Updated dependencies [[`d1098c5`](https://github.com/softistx/janus/commit/d1098c5b860144048da22348c8c6418471589cbe)]:
  - @softistx/janus@0.99.0
  - @softistx/janus-oauth@0.36.3

## 0.25.2

### Patch Changes

- Updated dependencies [[`7ec09fd`](https://github.com/softistx/janus/commit/7ec09fdf2c5185b3bead8cd39e62e6cccb92ab0b)]:
  - @softistx/janus@0.98.0
  - @softistx/janus-oauth@0.36.2

## 0.25.1

### Patch Changes

- Updated dependencies [[`74f98cf`](https://github.com/softistx/janus/commit/74f98cf79fdb520f63a059da512f4925d441dcbb)]:
  - @softistx/janus@0.97.0
  - @softistx/janus-oauth@0.36.1

## 0.25.0

### Minor Changes

- [#1189](https://github.com/softistx/janus/pull/1189) [`d8a4463`](https://github.com/softistx/janus/commit/d8a4463bd5ab0cbd23255cdf1c905345e2c258a9) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Revoking an OAuth grant is final. Approving again after a revocation (or with a narrower or differently bound consent) now opens a new grant under a new id instead of re-opening the revoked one, so a code, a refresh token, an access token or a device authorization issued before the revocation is refused and never stands again. `upsertGrant` of the memory and MongoDB stores replaces a revoked grant by a new one (a standing grant still keeps its id), `approveDevice` names a new grant when the standing one is revoked or narrowed, and the store conformance suite replaces `grants.reopenRevoked` and `grants.upsertKeepsIdentity` with `grants.upsertReplacesRevoked` and `grants.upsertRevokedNewId`. A custom store must do the same: never clear `revokedAt` in `upsertGrant`. A first code issued before a narrower re-consent is now refused (`invalid_grant`) instead of answering the narrower scope. Artifacts without any new field keep working: nothing changes in stored data. The revoked grant row is deleted on the new approval, so `grants.revoke(user, oldId)` then answers `false` and its history is gone; `revokeGrant` still closes the tokens stored under the old id. A code issued before its grant's `createdAt` is refused too, `approveDevice` offers a new id when it updates a standing grant, and the MongoDB `upsertGrant` never clears `revokedAt` under a concurrent revoke. A store keeps an offered id only when no row holds it; an upsert that finds the removed id offered again answers whatever is stored, so the store relies on its caller never offering the id of a grant that may be revoked, and the server offers a new id whenever it updates a standing grant.

### Patch Changes

- Updated dependencies [[`d8a4463`](https://github.com/softistx/janus/commit/d8a4463bd5ab0cbd23255cdf1c905345e2c258a9)]:
  - @softistx/janus-oauth@0.36.0

## 0.24.8

### Patch Changes

- Updated dependencies [[`90870e6`](https://github.com/softistx/janus/commit/90870e6d47f9334ce27c5b7c407602d53cb65c07)]:
  - @softistx/janus@0.96.0
  - @softistx/janus-oauth@0.35.11

## 0.24.7

### Patch Changes

- Updated dependencies [[`29e44f7`](https://github.com/softistx/janus/commit/29e44f71f553cc20abad0dbe3f220f59b444972c)]:
  - @softistx/janus@0.95.0
  - @softistx/janus-oauth@0.35.10

## 0.24.6

### Patch Changes

- Updated dependencies [[`5fca848`](https://github.com/softistx/janus/commit/5fca848ff32dddf86d5114b60994505676399d0d)]:
  - @softistx/janus@0.94.0
  - @softistx/janus-oauth@0.35.9

## 0.24.5

### Patch Changes

- Updated dependencies [[`73fd292`](https://github.com/softistx/janus/commit/73fd29213c5ec8366a2be61be78f94ebf54ba590)]:
  - @softistx/janus@0.93.0
  - @softistx/janus-oauth@0.35.8

## 0.24.4

### Patch Changes

- Updated dependencies [[`398b5a1`](https://github.com/softistx/janus/commit/398b5a1c5091f34be5b6beca8910e500260a9ee6)]:
  - @softistx/janus@0.92.0
  - @softistx/janus-oauth@0.35.7

## 0.24.3

### Patch Changes

- Updated dependencies [[`5b47c71`](https://github.com/softistx/janus/commit/5b47c7108c65775256178c22e9d3b08033bb2968)]:
  - @softistx/janus@0.91.0
  - @softistx/janus-oauth@0.35.6

## 0.24.2

### Patch Changes

- Updated dependencies [[`b834a9f`](https://github.com/softistx/janus/commit/b834a9f76d7e7dc406b0c363ad18aa9ce0ae481a)]:
  - @softistx/janus@0.90.0
  - @softistx/janus-oauth@0.35.4

## 0.24.1

### Patch Changes

- [#1132](https://github.com/softistx/janus/pull/1132) [`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Publish on npmjs with public access: no token or scope mapping is needed to install. The published tarballs no longer carry the declaration files of the conformance fixtures.
- Updated dependencies [[`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549)]:
  - @softistx/janus@0.89.3
  - @softistx/janus-oauth@0.35.2

## 0.24.0

### Minor Changes

- [#1125](https://github.com/softistx/janus/pull/1125) [`ed166b2`](https://github.com/softistx/janus/commit/ed166b2cc8898bf42b9131ab75bb3eb4be8c9bcf) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The OAuth store has an optional `listGrantsBySid(sid, now)` capability: the grants (`{ grantId, clientId }`, in id order, once each) that hold a standing token issued under a session `sid`, so back-channel logout can fan out one logout token per client of a session instead of sending subject-only tokens and skipping the clients that require a `sid`. The memory store and `@softistx/janus-oauth-mongo` implement it (MongoDB: a partial `sid` index on both token collections, created by `syncMongoOAuth`; run it after upgrading); two conformance cases (`grants.listBySid`, `grants.listBySidStanding`) and an outage case cover it, and a store without it passes them untried. `OAuthSessionGrant` and `OAuthSessionGrants` are exported. The janus-oidc back-channel logout guide shows the recipe. Fixes [#1124](https://github.com/softistx/janus/issues/1124).

### Patch Changes

- Updated dependencies [[`ed166b2`](https://github.com/softistx/janus/commit/ed166b2cc8898bf42b9131ab75bb3eb4be8c9bcf)]:
  - @softistx/janus-oauth@0.35.0

## 0.23.0

### Minor Changes

- [#1119](https://github.com/softistx/janus/pull/1119) [`a402dd8`](https://github.com/softistx/janus/commit/a402dd810cf64901c0fdcb042420bc46ea9719f1) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `sid` in ID Tokens, so Back-Channel Logout can advertise session support. `@softistx/janus-oauth` gains an optional `sid` on `OAuthOpenIdFields` and on `ApproveOptions` (`approve`, `approveDevice`, and the GraphQL `approveOptions`); it defaults to the janus session id of the `Authenticated` that `consent()` answered, and travels from the code to the access and refresh tokens like `authTime`, `amr` and `acr`. `OAuthTokenResponseContext` exposes it. `@softistx/janus-oidc` puts it in the ID Token as `sid` (on a refresh too), reserves the `sid` claim so `claims()` cannot forge it, lists it in `claims_supported`, and discovery now publishes `backchannel_logout_session_supported: true` beside `backchannel_logout_supported`, so clients that registered `backchannel_logout_session_required` are reached when `backchannelLogout` gets the same `sid`. An approval made with a bare user (no `Authenticated`) carries none. [#1112](https://github.com/softistx/janus/issues/1112)
  
  Migration:
  
  - `@softistx/janus-oauth-mongo`: run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` in the partitioned layout) before deploying, or the older validators refuse the new `sid` field on codes, tokens and device authorizations (code 121).
  - A third-party store must keep the optional `sid` on codes, access and refresh tokens and an approved device authorization, and pass the extended conformance cases `codes.openIdRoundTrip`, `tokens.openIdRoundTrip` and `device.approve`.
  - A `claims()` function that returned `sid` now has it dropped, as `acr` is.
  - Not included: deriving the `clientIds` of a session from its grants (a follow-up).

### Patch Changes

- Updated dependencies [[`a402dd8`](https://github.com/softistx/janus/commit/a402dd810cf64901c0fdcb042420bc46ea9719f1)]:
  - @softistx/janus-oauth@0.34.0

## 0.22.1

### Patch Changes

- Updated dependencies [[`5dbf0f0`](https://github.com/softistx/janus/commit/5dbf0f02dabf0a114b63ec9c9945b6885bb9b49c)]:
  - @softistx/janus-oauth@0.33.0

## 0.22.0

### Minor Changes

- [#1111](https://github.com/softistx/janus/pull/1111) [`b3bb7d1`](https://github.com/softistx/janus/commit/b3bb7d160eaff531353cc26475834d8997d46eec) Thanks [@SteveGT96](https://github.com/SteveGT96)! - OpenID Connect Back-Channel Logout 1.0: `createOidcProvider({ backchannelLogout })` adds `provider.backchannelLogout(oauth, { subject, sid?, clientIds, keys? })`, which signs a logout token (`typ: logout+jwt`, `events`, `sub` and/or `sid`, 2 minutes, never a `nonce`) with the issuer's current key and POSTs it, form-encoded, to each client's `backchannel_logout_uri` with a timeout, bounded retries and a concurrency of 8 through an address-guarded `fetch` by default (private, loopback and link-local addresses are refused; `allowPrivateAddresses: true` or your own `fetch` replaces it). It answers one result per client (`delivered`, `failed` or `skipped`) and never throws for one client's failure. Discovery then publishes `backchannel_logout_supported`, not `backchannel_logout_session_supported`: the ID Tokens carry no `sid`, so a `backchannel_logout_session_required` client is skipped unless you issue the `sid` through `claims()` and pass it. A result's `error` is a fixed word (`network`, `timeout`, `status <n>`, `store`, `signing`, `invalid uri`, `blocked`; a URI the guard refuses is `blocked`: final for a refused address, host or port, and a name that does not resolve is retried first), `@softistx/janus-oauth` exports the guard as `createGuardedFetch` (options `GuardedFetchOptions`: `resolve`, `transport`, `allowHosts`, `allowPorts`), and its pinned transport now sends a string, bytes (any `ArrayBuffer` view) or `URLSearchParams` request body. `allowHosts` entries are checked when the guard or the metadata fetcher is built: an empty entry, a scheme, a path, a port or a bare `*.` is a `TypeError`. `tokenLifetime` is capped at 10 minutes. A client registers `backchannelLogoutUri` (`https:` only, no fragment) and `backchannelLogoutSessionRequired` on the record, `createClient`, and dynamic registration (`backchannel_logout_uri`, `backchannel_logout_session_required`); a client metadata document ignores both. [#1110](https://github.com/softistx/janus/issues/1110)
  
  Migration:
  
  - `@softistx/janus-oauth-mongo`: run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` in the partitioned layout) before deploying, or the older `oauthClients` validator refuses the two new fields (code 121).
  - A third-party client store must keep `backchannelLogoutUri` and `backchannelLogoutSessionRequired` and pass the new conformance case `clients.backchannelLogoutRoundTrip`.
  - `OAuthClientInfo` gains the two optional fields; `OidcProvider` gains `backchannelLogout`, so a hand-built provider double must add it.

### Patch Changes

- Updated dependencies [[`b3bb7d1`](https://github.com/softistx/janus/commit/b3bb7d160eaff531353cc26475834d8997d46eec)]:
  - @softistx/janus-oauth@0.32.0

## 0.21.4

### Patch Changes

- Updated dependencies [[`55e35a3`](https://github.com/softistx/janus/commit/55e35a3acdac04142a0892775adf6fadbe90894e)]:
  - @softistx/janus@0.89.0
  - @softistx/janus-oauth@0.31.2

## 0.21.3

### Patch Changes

- Updated dependencies [[`3c3a6a8`](https://github.com/softistx/janus/commit/3c3a6a8760f7f46293a28bd19dce4f41201c0b28)]:
  - @softistx/janus@0.88.0
  - @softistx/janus-oauth@0.31.1

## 0.21.2

### Patch Changes

- Updated dependencies [[`5dc7d50`](https://github.com/softistx/janus/commit/5dc7d50118992f68343e3038253c4ca73458fe99)]:
  - @softistx/janus-oauth@0.31.0

## 0.21.1

### Patch Changes

- Updated dependencies [[`a729972`](https://github.com/softistx/janus/commit/a729972295c2a399ddade144c9ef16da89fbf82b)]:
  - @softistx/janus@0.87.0
  - @softistx/janus-oauth@0.30.1

## 0.21.0

### Minor Changes

- [#1096](https://github.com/softistx/janus/pull/1096) [`1e103e5`](https://github.com/softistx/janus/commit/1e103e5ddc6dfd0ec717d647296006fb52bc356d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - RP-Initiated Logout 1.0: `createOidcProvider({ endSession: { endSession, confirm, defaultRedirect } })` adds an `end_session_endpoint` (GET and POST, `<issuer>/end-session` or `paths.endSession`), advertised in discovery only when enabled. An `id_token_hint` signed by the issuer is accepted even when expired; `post_logout_redirect_uri` must be registered exactly for the client, otherwise the answer is a 400 `invalid_request` with no redirect and nothing ended. A missing or invalid hint, a valid hint with several audiences and no `client_id` (`ambiguousClient`), or a session of another user (`otherUser`) goes to your `confirm` hook, with the reason `missingHint`, `invalidHint`, `ambiguousClient` or `otherUser`. `@softistx/janus-oauth` gains `postLogoutRedirectUris` on the client record, `createClient`, dynamic registration (`post_logout_redirect_uris`) and metadata documents, `OAuthServer.client(clientId)` (typed by the new `OAuthClientLookup`), and the conformance case `clients.postLogoutRedirectUrisRoundTrip`; `@softistx/janus-oauth-mongo` stores the field.
  
  **Migration**:
  
  1. Run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)`) before deploying, or the older `oauthClients` validator refuses `postLogoutRedirectUris` (code 121).
  2. `OAuthServer` gains a required `client()`: a fake or mock `OAuthServer` must add `client: async () => null` (or delegate to your store), and a store passes the new conformance case `clients.postLogoutRedirectUrisRoundTrip`.
  3. `OAuthClientInfo.postLogoutRedirectUris` is optional (absent means none), so a hand-built `OAuthClientInfo` still compiles.
  
  Nothing else changes for an app that does not set `endSession`. [#1095](https://github.com/softistx/janus/issues/1095)

### Patch Changes

- Updated dependencies [[`1e103e5`](https://github.com/softistx/janus/commit/1e103e5ddc6dfd0ec717d647296006fb52bc356d)]:
  - @softistx/janus-oauth@0.30.0

## 0.20.9

### Patch Changes

- Updated dependencies [[`314f05c`](https://github.com/softistx/janus/commit/314f05cdddd0365c8469d488bbd0f6767d60a5e8)]:
  - @softistx/janus@0.86.0
  - @softistx/janus-oauth@0.29.1

## 0.20.8

### Patch Changes

- Updated dependencies [[`be69a65`](https://github.com/softistx/janus/commit/be69a65c6acfeac46f147edf18219b4909a01ccb)]:
  - @softistx/janus-oauth@0.29.0

## 0.20.7

### Patch Changes

- Updated dependencies [[`850d308`](https://github.com/softistx/janus/commit/850d308eb6c1ca3843321b53b2ee3a2743decd8b)]:
  - @softistx/janus@0.85.0
  - @softistx/janus-oauth@0.28.5

## 0.20.6

### Patch Changes

- Updated dependencies [[`6865ebb`](https://github.com/softistx/janus/commit/6865ebb0cbbd7145a25cac65b21016507b2a4f6a)]:
  - @softistx/janus@0.84.0
  - @softistx/janus-oauth@0.28.4

## 0.20.5

### Patch Changes

- Updated dependencies [[`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188)]:
  - @softistx/janus@0.83.0
  - @softistx/janus-oauth@0.28.3

## 0.20.4

### Patch Changes

- Updated dependencies [[`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a)]:
  - @softistx/janus@0.82.0
  - @softistx/janus-oauth@0.28.2

## 0.20.3

### Patch Changes

- Updated dependencies [[`85d4a44`](https://github.com/softistx/janus/commit/85d4a4466a67c3368acced541af9113d0d4fbc8e)]:
  - @softistx/janus@0.81.0
  - @softistx/janus-oauth@0.28.1

## 0.20.2

### Patch Changes

- Updated dependencies [[`1581e74`](https://github.com/softistx/nxgt-janus/commit/1581e748de640a345fe7353fef29d11e5f6b3d02)]:
  - @softistx/janus-oauth@0.28.0

## 0.20.1

### Patch Changes

- Updated dependencies [[`2b0dbe9`](https://github.com/softistx/nxgt-janus/commit/2b0dbe96c81b1f88e74588a84e65c45b3d9577fb)]:
  - @softistx/janus@0.80.0
  - @softistx/janus-oauth@0.27.1

## 0.20.0

### Minor Changes

- [#993](https://github.com/softistx/nxgt-janus/pull/993) [`9c48ef2`](https://github.com/softistx/nxgt-janus/commit/9c48ef2d2f374442cbd70bb3c3db3ab1c287bab1) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add the `client_credentials` grant (RFC 6749 §4.4) to `@softistx/janus-oauth`: a confidential client asks the token endpoint for an access token of its own, with no user.
  
  - Opt in twice: the server option `clientCredentials: true` (the grant is then listed in `grant_types_supported`), and per client `grantTypes: ['client_credentials']` with `allowedScopes` and `defaultScopes` on `createClient` (and on `OAuthClientRecord`, stored by `@softistx/janus-oauth-mongo`). Public clients are refused; dynamic registration and metadata documents never register the grant.
  - The access token's subject is the client id, it has no refresh token or id token, `resource` (RFC 8707) or `defaultResource` sets the audience, scopes are cut to the client's allowed ones, and a DPoP-bound client or proof binds the token.
  - Hooks and events see a client-only subject: `subjectType: 'client'` on `AccessTokenClaimsContext`, `OAuthTokenResponseContext` and `OAuthPrincipal`, a new `oauth.token.issued` event without `userId`. The token exchange grant refuses a client-only subject token.
  - `@softistx/janus-oidc`: the `tokenResponse` hook adds no `id_token` for this grant.
  - Three opt-ins: the server option, `resources[url].clientCredentials: true` (the audience; others and an un-opted `defaultResource` answer `invalid_target`), and `bearerCaller({ clientCredentials: true })` / `authenticate(token, { clientCredentials: true })` for the API side, which then sees a `ClientCredentialsCaller` (`kind: 'client'`, `userId: null`) or an `OAuthClientPrincipal`. Without it a client-only token is 401 `invalid_token`.
  - A client-only token stops working as soon as its client is deleted, loses the grant or the scope: introspection and `authenticate` agree, and the token endpoint revokes a token issued in a race.
  - Revoking a client-only grant (`revokeForClient`) does not cut the client off, it asks again: delete the client, drop the grant type or rotate the secret.
  - `@softistx/janus-oidc`: `userinfo` answers a client-only token with 401 `invalid_token`.
  
  Upgrade notes (types; a minor on 0.x):
  
  - `OAuthPrincipal` becomes a union on `subjectType` (`OAuthUserPrincipal | OAuthClientPrincipal`).
  - `OAuthServer.clientCredentials` is a new required member: a hand-built double adds it.
  - `OAuthClientGrantType` gains `'client_credentials'`, `OAuthEventType` gains `'oauth.token.issued'`.
  - A custom store passes the new conformance cases `clients.credentialScopesRoundTrip` and `grants.reopenRevoked`.
  
  See "Upgrading to the client_credentials grant" in the troubleshooting page.

### Patch Changes

- Updated dependencies [[`9c48ef2`](https://github.com/softistx/nxgt-janus/commit/9c48ef2d2f374442cbd70bb3c3db3ab1c287bab1)]:
  - @softistx/janus-oauth@0.27.0

## 0.19.1

### Patch Changes

- Updated dependencies [[`4fb5bcf`](https://github.com/softistx/nxgt-janus/commit/4fb5bcfb214d04e3c19abc7c28b5fb67ca29bf5d)]:
  - @softistx/janus@0.79.0
  - @softistx/janus-oauth@0.26.1

## 0.19.0

### Minor Changes

- [#980](https://github.com/softistx/nxgt-janus/pull/980) [`461dc2f`](https://github.com/softistx/nxgt-janus/commit/461dc2f8e26c7af7702432168b09e92f325be551) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `countClients({ source? })`: how many clients a store holds, all of them or those of one source, for a usage quota or a console's total without paging `listClients`. `@softistx/janus-oauth` adds the optional store method `countClients` (memory store, conformance and outage cases), `oauth.grants.countClients()`, the `OAuthClientCountOptions` type and the shared check `oauthClientCountSource()`. `@softistx/janus-oauth-mongo` implements it as one `countDocuments` inside the store's partition, on a new `source` index of the clients collections: run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) after upgrading to create it. Existing third-party stores keep working.

### Patch Changes

- Updated dependencies [[`461dc2f`](https://github.com/softistx/nxgt-janus/commit/461dc2f8e26c7af7702432168b09e92f325be551), [`0c7b852`](https://github.com/softistx/nxgt-janus/commit/0c7b8529332b37f7c675763acd6dbfcb2485c18c)]:
  - @softistx/janus-oauth@0.26.0

## 0.18.9

### Patch Changes

- Updated dependencies [[`d28753d`](https://github.com/softistx/nxgt-janus/commit/d28753ddf3def371d68e660b06e0f88c52f147c3), [`84c83a9`](https://github.com/softistx/nxgt-janus/commit/84c83a9f1c169584b378ec62ba26331911ca0306)]:
  - @softistx/janus@0.78.0
  - @softistx/janus-oauth@0.25.0

## 0.18.8

### Patch Changes

- Updated dependencies [[`43fea1d`](https://github.com/softistx/nxgt-janus/commit/43fea1d89aee68d530ec6dcfbca467f43111e8aa)]:
  - @softistx/janus@0.77.0
  - @softistx/janus-oauth@0.24.1

## 0.18.7

### Patch Changes

- Updated dependencies [[`f8a1484`](https://github.com/softistx/nxgt-janus/commit/f8a14846610a403f4c8e12271939f2a4e052e404), [`2b35c41`](https://github.com/softistx/nxgt-janus/commit/2b35c4142ab0890837cd6d6820414285a4290afd), [`6c8f694`](https://github.com/softistx/nxgt-janus/commit/6c8f694068c68f763329089fb7b35f5a506da395), [`4729f1c`](https://github.com/softistx/nxgt-janus/commit/4729f1c5e7ad4844c10dfd4564cbfbf3fe1d96e7)]:
  - @softistx/janus-oauth@0.24.0
  - @softistx/janus@0.76.0

## 0.18.6

### Patch Changes

- Updated dependencies [[`49dcac4`](https://github.com/softistx/nxgt-janus/commit/49dcac49cdb8bfb3202f7390faf7e763bc927765), [`894273f`](https://github.com/softistx/nxgt-janus/commit/894273ff1f6883a2e75531146eeb1ed147fee420)]:
  - @softistx/janus@0.75.0
  - @softistx/janus-oauth@0.23.8

## 0.18.5

### Patch Changes

- Updated dependencies [[`554b1de`](https://github.com/softistx/nxgt-janus/commit/554b1de85689324f39aeb35929ea080fe82016e7)]:
  - @softistx/janus@0.74.0
  - @softistx/janus-oauth@0.23.7

## 0.18.4

### Patch Changes

- [#935](https://github.com/softistx/nxgt-janus/pull/935) [`d116dec`](https://github.com/softistx/nxgt-janus/commit/d116decfbb9d431e459e008cca9a8cc6add09ae6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - publish to registry.npmjs.org, public; README install section
- Updated dependencies [[`d116dec`](https://github.com/softistx/nxgt-janus/commit/d116decfbb9d431e459e008cca9a8cc6add09ae6), [`22938c0`](https://github.com/softistx/nxgt-janus/commit/22938c0fdcbe3e90c6f8e8ae5e8efa4d38e970fd)]:
  - @softistx/janus-oauth@0.23.6
  - @softistx/janus@0.73.1

## 0.18.3

### Patch Changes

- Updated dependencies [[`c08989d`](https://github.com/softistx/nxgt-janus/commit/c08989dc80995a42b037c17f5273c29970370b6a)]:
  - @softistx/janus@0.73.0
  - @softistx/janus-oauth@0.23.3

## 0.18.2

### Patch Changes

- Updated dependencies [[`484100e`](https://github.com/softistx/nxgt-janus/commit/484100eb5b6fd10fc3b7f3278caf9bdf6bf2072b)]:
  - @softistx/janus@0.72.0
  - @softistx/janus-oauth@0.23.2

## 0.18.1

### Patch Changes

- Updated dependencies [[`ff9d162`](https://github.com/softistx/nxgt-janus/commit/ff9d162c77b0be6c6703a0ea6d3c156f54692782)]:
  - @softistx/janus@0.71.0
  - @softistx/janus-oauth@0.23.1

## 0.18.0

### Minor Changes

- [#896](https://github.com/softistx/nxgt-janus/pull/896) [`0c1beb2`](https://github.com/softistx/nxgt-janus/commit/0c1beb26fd4470d5e8623215b71cab95fa646577) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The pending authorization request keeps `acr_values`, `max_age`, `prompt` and `login_hint`, from `/authorize` and from `/par` (kept through the redemption), validated: `max_age` is a non-negative integer, `prompt` a list of `none`, `login`, `consent`, `select_account` (`none` alone), and a bad value is `invalid_request`. `AuthorizationView` gains `acrValues` (`[]`), `maxAge` (`null`), `prompt` (`[]`) and `loginHint` (`null`), and the GraphQL `OAuthRequest` the matching fields. The package keeps and exposes them and enforces none: the application decides what proof to demand. The request record gains four optional members (a third-party store passes the new conformance case `requests.authenticationHintsRoundTrip`), and the Mongo `oauthRequests` collections persist them (run `syncMongoOAuth`). `createOidcProvider({ acrValuesSupported })` publishes `acr_values_supported` in discovery.

### Patch Changes

- Updated dependencies [[`05b7e8e`](https://github.com/softistx/nxgt-janus/commit/05b7e8e9ff28081dca90689d8a157cceaba51290), [`0c1beb2`](https://github.com/softistx/nxgt-janus/commit/0c1beb26fd4470d5e8623215b71cab95fa646577), [`36f1d19`](https://github.com/softistx/nxgt-janus/commit/36f1d1984a20854c011bab1e497b8615bb8ac3ef), [`fc6a247`](https://github.com/softistx/nxgt-janus/commit/fc6a24794c31ad9037ce8996d1eb6e17d7e52218), [`ad06585`](https://github.com/softistx/nxgt-janus/commit/ad065854fcc729167fa7c4cf93df17ca6d41d17e)]:
  - @softistx/janus-oauth@0.23.0
  - @softistx/janus@0.70.0

## 0.17.4

### Patch Changes

- Updated dependencies [[`c357324`](https://github.com/softistx/nxgt-janus/commit/c357324a5d77e3c5504eb8e4f533b27c4be6f641)]:
  - @softistx/janus-oauth@0.22.0

## 0.17.3

### Patch Changes

- Updated dependencies [[`ed8f01a`](https://github.com/softistx/nxgt-janus/commit/ed8f01a45de2d6a1463c1362fa693495211917f3)]:
  - @softistx/janus-oauth@0.21.0

## 0.17.2

### Patch Changes

- Updated dependencies [[`66fcbe0`](https://github.com/softistx/nxgt-janus/commit/66fcbe0600adb3dbb3715a0a17ec89fa657f7936), [`9dbdfd5`](https://github.com/softistx/nxgt-janus/commit/9dbdfd588b80ec5c2d6172284cc6551ec617dfb0)]:
  - @softistx/janus@0.69.0
  - @softistx/janus-oauth@0.20.2

## 0.17.1

### Patch Changes

- Republish with the built `dist/`. The previous versions (janus 0.68.1, janus-oauth 0.20.0, janus-oauth-mongo 0.17.0, janus-oidc 0.3.29) were published without their build and cannot be resolved; skip them and take this version instead. No code change.
- Updated dependencies [`8c6118c`]:
  - @softistx/janus@0.68.2
  - @softistx/janus-oauth@0.20.1

## 0.17.0

### Minor Changes

- [#859](https://github.com/softistx/nxgt-janus/pull/859) [`46bc124`](https://github.com/softistx/nxgt-janus/commit/46bc124019323c0b7db15eb5e3df94f62c8daca3) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Store RFC 9396 authorization details (needs `@softistx/janus-oauth` 0.20.0): a canonical JSON string on requests, codes, grants, tokens and device authorizations, and `authorizationDetailsTypes` on clients. The collection validators change: run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) before deploying the new server, or writes that carry the new fields answer `Document failed validation`. The sync sends `collMod`, which needs the `dbAdmin` role. No data migration: rows already stored are read back unchanged.

### Patch Changes

- Updated dependencies [[`89a28ca`](https://github.com/softistx/nxgt-janus/commit/89a28cab949b801e1861fcd574190099705d1b2f), [`2c3837d`](https://github.com/softistx/nxgt-janus/commit/2c3837d35885371e0d32cb65ed5bb27ddcc85c37)]:
  - @softistx/janus@0.68.1
  - @softistx/janus-oauth@0.20.0

## 0.16.5

### Patch Changes

- Updated dependencies [[`d521348`](https://github.com/softistx/nxgt-janus/commit/d521348143c93d2dea80dc115adfb640baf5278a)]:
  - @softistx/janus@0.68.0
  - @softistx/janus-oauth@0.19.2

## 0.16.4

### Patch Changes

- Updated dependencies [[`3cd8a84`](https://github.com/softistx/nxgt-janus/commit/3cd8a8462932b8a4015886bcb54c9289b74bc62e)]:
  - @softistx/janus@0.67.0
  - @softistx/janus-oauth@0.19.1

## 0.16.3

### Patch Changes

- Updated dependencies [[`b777555`](https://github.com/softistx/nxgt-janus/commit/b777555629fb5b6199f0d2b619c7395221669c84)]:
  - @softistx/janus-oauth@0.19.0

## 0.16.2

### Patch Changes

- Updated dependencies [[`7888a07`](https://github.com/softistx/nxgt-janus/commit/7888a07c396916dda558c6261847b829ddce0a4d)]:
  - @softistx/janus-oauth@0.18.0

## 0.16.1

### Patch Changes

- Updated dependencies [[`32d6288`](https://github.com/softistx/nxgt-janus/commit/32d6288c7538d9716d630f66fb84e63ce8dea046)]:
  - @softistx/janus@0.66.0
  - @softistx/janus-oauth@0.17.1

## 0.16.0

### Minor Changes

- [#843](https://github.com/softistx/nxgt-janus/pull/843) [`26c7e2c`](https://github.com/softistx/nxgt-janus/commit/26c7e2c2d5347be07ab097c7906a33c7aa792c9c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Persists the optional `actor` of a delegated access token (the token exchange grant of `@softistx/janus-oauth`) and accepts the token-exchange grant type in a client's `grantTypes`; `revokeClientGrants` also revokes the access tokens a client holds under another client's grant. The store passes the new conformance cases `tokens.actor` and `grants.revokeClientForeign`. Two validators change (`oauthClients` and the access-token collections): run `syncMongoOAuth(db)` before deploying. Peers `@softistx/janus-oauth` 0.17.

### Patch Changes

- Updated dependencies [[`26c7e2c`](https://github.com/softistx/nxgt-janus/commit/26c7e2c2d5347be07ab097c7906a33c7aa792c9c)]:
  - @softistx/janus-oauth@0.17.0

## 0.15.1

### Patch Changes

- [#825](https://github.com/softistx/nxgt-janus/pull/825) [`ef1688a`](https://github.com/softistx/nxgt-janus/commit/ef1688add10a3bbdaf08955ccd3ff14fefb53f75) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Report a bad `Db`'s type, never its value. The wiring and purge errors of `createMongoOAuth`, `createMongoSigningKeys`, `purgeMongoOAuthPartition` and `purgeMongoStoresPartition` now say `(got <typeof db>)` and refuse any value without a `collection` function, so a connection string passed by mistake never reaches a log.

- [#830](https://github.com/softistx/nxgt-janus/pull/830) [`8a76b63`](https://github.com/softistx/nxgt-janus/commit/8a76b63efe6c5b97409ae1cb8cf7d7fd4d7c9e8b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Passes the new `grants.accessOnly` conformance case of `@softistx/janus-oauth` (a grant with no refresh row is revoked, and its lapsed access token swept); peers `@softistx/janus-oauth` 0.16.
- Updated dependencies [[`8a76b63`](https://github.com/softistx/nxgt-janus/commit/8a76b63efe6c5b97409ae1cb8cf7d7fd4d7c9e8b), [`8df5702`](https://github.com/softistx/nxgt-janus/commit/8df570286ff6b872b447cd623da576f9e423c409)]:
  - @softistx/janus-oauth@0.16.0
  - @softistx/janus@0.65.0

## 0.15.0

### Minor Changes

- [#817](https://github.com/softistx/nxgt-janus/pull/817) [`93f6040`](https://github.com/softistx/nxgt-janus/commit/93f604025bf80409875e7c5b55101e054bc4d4ca) Thanks [@SteveGT96](https://github.com/SteveGT96)! - DPoP (RFC 9449) for `@softistx/janus-oauth`. `createMongoDPoPReplayCache(db)` is the `DPoPReplayCache` of its `dpop` option, in a new TTL collection `oauthDpopReplay` (a unique `_id`, one atomic upsert per proof, a lapsed document counted as unused before the TTL monitor reaps it; `StoreFailure` on an outage), and it passes the replay-cache conformance suite. The store keeps the new optional fields in both layouts: `jkt` on access and refresh tokens, `dpopJkt` on requests and codes, `dpopBoundAccessTokens` on clients.
  
  **Run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) before the first write of a new field.** Four validators change (`oauthClients.dpopBoundAccessTokens`, `dpopJkt` on `oauthRequests` and `oauthCodes`, `jkt` on both token collections), and the sync creates `oauthDpopReplay` (nine collections now, the replay cache included in the partitioned sync: its keys carry no partition); a write that carries a new field before it fails with `Document failed validation`. Requires `@softistx/janus-oauth` with `dpop`.

### Patch Changes

- Updated dependencies [[`93f6040`](https://github.com/softistx/nxgt-janus/commit/93f604025bf80409875e7c5b55101e054bc4d4ca)]:
  - @softistx/janus-oauth@0.15.0

## 0.14.0

### Minor Changes

- [#806](https://github.com/softistx/nxgt-janus/pull/806) [`b0c6518`](https://github.com/softistx/nxgt-janus/commit/b0c6518a71b065e6ce1d02a4cb3be9dd48f54617) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The store carries the optional `requirePushedAuthorizationRequests` of a client (pushed authorization requests, `@softistx/janus-oauth`), in both layouts, with `true`, `false` and absent kept apart; it passes the two new conformance cases (`requests.opaqueId`, `clients.requirePushedAuthorizationRequestsRoundTrip`). A pushed request is stored like a pending one, so there is no new collection or index. **Run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` in the partitioned layout) on an existing database before deploying**: the `oauthClients` validator an earlier version wrote refuses extra fields, so saving a client with `requirePushedAuthorizationRequests` fails with `Document failed validation` (code 121) until the sync replaces it. Requires `@softistx/janus-oauth` with the option.

### Patch Changes

- Updated dependencies [[`b0c6518`](https://github.com/softistx/nxgt-janus/commit/b0c6518a71b065e6ce1d02a4cb3be9dd48f54617)]:
  - @softistx/janus-oauth@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [[`dc81ae8`](https://github.com/softistx/nxgt-janus/commit/dc81ae8f0ececdc8e1382d81072a1607de5099b2)]:
  - @softistx/janus-oauth@0.13.0

## 0.13.1

### Patch Changes

- [#796](https://github.com/softistx/nxgt-janus/pull/796) [`c90db69`](https://github.com/softistx/nxgt-janus/commit/c90db695e861ece9c412ee68fe9a026b48d58896) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Roadmap: the device authorization grant is shipped (0.12.0 and 0.13.0); the two follow-ups are listed under Next.
- Updated dependencies [[`963545d`](https://github.com/softistx/nxgt-janus/commit/963545d40cc69d236a8145b19f0a2dd0a06b6da5), [`c90db69`](https://github.com/softistx/nxgt-janus/commit/c90db695e861ece9c412ee68fe9a026b48d58896)]:
  - @softistx/janus-oauth@0.12.1

## 0.13.0

### Minor Changes

- [#788](https://github.com/softistx/nxgt-janus/pull/788) [`c4e4dfb`](https://github.com/softistx/nxgt-janus/commit/c4e4dfb4467da8425f6aebdb140f8a31d934dafb) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Stores device authorization requests (RFC 8628, [#500](https://github.com/softistx/nxgt-janus/issues/500)): `createMongoOAuth` now implements the `device` capability of `@softistx/janus-oauth`, in both the default and the partitioned layout.
  
  - **Run `syncMongoOAuth` (or `syncMongoOAuthPartitioned`) before you enable the device grant**: it creates the `oauthDeviceAuthorizations` collection (`oauthPartitionedDeviceAuthorizations` when partitioned) with a unique index on the user code's hash, indexes on `userId`, `grantId` and `clientId`, and a TTL index that drops a request a day after it lapsed. It also widens the clients validator to the device grant type: without it, storing a client that lists `urn:ietf:params:oauth:grant-type:device_code` fails with a document validation error (code 121), and two requests could share a user code.
  - **Revoking spends device approvals**: `revokeGrant`, `revokeUserGrants`, `revokeClientGrants` and `revokeGrantsByResource` spend the approved, unconsumed device authorizations of what they revoke as `denied` (and `revokeGrant` honours `spare`), so a held code polls `access_denied`.
  - `deleteUserGrants` also removes the user's device authorizations.
  - `purgeMongoOAuthPartition` also empties the partition's device authorizations, and its result gains `deviceAuthorizations` (the count). Code that compares the whole result object must expect the new key.
  - A poll that names another client or resource answers `absent` and writes nothing, and an approval is handed over exactly once, even under concurrent polls.

### Patch Changes

- [#779](https://github.com/softistx/nxgt-janus/pull/779) [`97acd77`](https://github.com/softistx/nxgt-janus/commit/97acd77293a600aee438bc57cc819b265180ea60) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Declarations are now emitted by TypeScript 7.
- Updated dependencies [[`5616e11`](https://github.com/softistx/nxgt-janus/commit/5616e11de3155c7af98da904794e2ccf9d06573a), [`97acd77`](https://github.com/softistx/nxgt-janus/commit/97acd77293a600aee438bc57cc819b265180ea60)]:
  - @softistx/janus-oauth@0.12.0

## 0.12.5

### Patch Changes

- Updated dependencies [[`a7722d0`](https://github.com/softistx/nxgt-janus/commit/a7722d0c785e9f3f8cff4fa6d3549ad3d893f1b8)]:
  - @softistx/janus@0.64.0
  - @softistx/janus-oauth@0.11.5

## 0.12.4

### Patch Changes

- Updated dependencies [[`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c)]:
  - @softistx/janus@0.63.0
  - @softistx/janus-oauth@0.11.4

## 0.12.3

### Patch Changes

- Updated dependencies [[`65505b7`](https://github.com/softistx/nxgt-janus/commit/65505b7a1d060365bb970d0114893c2989f71539)]:
  - @softistx/janus@0.62.0
  - @softistx/janus-oauth@0.11.3

## 0.12.2

### Patch Changes

- [#759](https://github.com/softistx/nxgt-janus/pull/759) [`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Install from npm.softistx.com; published to npm.softistx.com and GitHub Packages.
- Updated dependencies [[`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659)]:
  - @softistx/janus@0.61.1
  - @softistx/janus-oauth@0.11.2

## 0.12.1

### Patch Changes

- Updated dependencies [[`bf857ba`](https://github.com/softistx/nxgt-janus/commit/bf857ba7e89d42553d095c16f3c46743e3dd597f)]:
  - @softistx/janus@0.61.0
  - @softistx/janus-oauth@0.11.1

## 0.12.0

### Minor Changes

- [#741](https://github.com/softistx/nxgt-janus/pull/741) [`13b7ed1`](https://github.com/softistx/nxgt-janus/commit/13b7ed1d11d8809942dfe7c41bbebf24b76b7e9c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Bound grants and a bearer resolver for MCP endpoints.
  
  - `approve(who, id, { scopes, bound })` binds a grant to one object (`OAuthBound`, `{ type, id }`); approving again with another object, or none, revokes the tokens the grant opened. `OAuthPrincipal` answers `bound` and `clientName`; `grants.list(user, { bound })`, `grants.revokeAllBound()` and `grants.listBound()`; `OAuthGrantView.bound`. The store keeps it through the new optional `listBoundGrants` capability, with three conformance cases.
  - `bearerCaller({ accounts, oauth, resource })` resolves an `Authorization: Bearer` API key or OAuth access token to `{ kind, id, name, userId, scopes, bound }`, or to the 401 (with its `WWW-Authenticate` challenge) or 503 to answer. `ProtectedResource.scopes`.
  - `mcpClientDefaults`, `MCP_CLIENT_REDIRECT_URIS` and `MCP_METADATA_DOCUMENT_HOSTS`: the MCP clients' redirect URIs, metadata-document hosts and lifetimes, to spread into `createOAuthServer()`.
  - GraphQL: `OAuthBound`, `OAuthBoundInput`, `OAuthConnectedApp.bound`, `connectedApps(bound:)` and `approveOAuthRequest(bound:)`, turned on by `oauthResolvers({ bound: { allowed, required } })`.
  - `@softistx/janus-oauth-mongo` stores a grant's `bound`, implements `listBoundGrants`, and adds the partial `bound` index on `oauthGrants`: rerun `syncMongoOAuth()` (or `syncMongoOAuthPartitioned()`) before deploying: the earlier collection validator refuses a grant with a `bound` (`Document failed validation`, code 121), and the sync replaces it and creates the index. `bearerCaller` reads the API key `scopes` and `bound` of the matching `@softistx/janus` release, so upgrade both together.
  
  The new members of `OAuthPrincipal`, `OAuthGrantView`, `OAuthGrants` and `ProtectedResource` are required: a hand-written test double of one of them needs them too.

### Patch Changes

- Updated dependencies [[`7b318e2`](https://github.com/softistx/nxgt-janus/commit/7b318e2aa685e147cf2b03fc23b7a5e9ea0077f7), [`13b7ed1`](https://github.com/softistx/nxgt-janus/commit/13b7ed1d11d8809942dfe7c41bbebf24b76b7e9c), [`6b0e8d1`](https://github.com/softistx/nxgt-janus/commit/6b0e8d1437134794e053b6297f68e344f8c85e62)]:
  - @softistx/janus@0.60.0
  - @softistx/janus-oauth@0.11.0

## 0.11.0

### Minor Changes

- [#728](https://github.com/softistx/nxgt-janus/pull/728) [`2a1c46c`](https://github.com/softistx/nxgt-janus/commit/2a1c46c58a8536468bc0944ee385a053d81d0d70) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Rotate the signing-key master key without losing the stored keys. `createMongoSigningKeys` now accepts `encryptionKey` as a list: the first key seals every new record and any key of the list opens one (a list must be non-empty, hold 32-byte keys, and hold none twice; a single key behaves as before). The new `resealMongoSigningKeys(db, { encryptionKey, partition? })` re-encrypts the partition's stored keys under the first key and answers `{ resealed, current, skipped }`; it is idempotent and never overwrites a record changed meanwhile. To rotate, deploy `[oldKey, newKey]`, then `[newKey, oldKey]`, run `resealMongoSigningKeys` until it answers `resealed: 0` and `skipped: 0`, then deploy `newKey` alone. Fixes [#654](https://github.com/softistx/nxgt-janus/issues/654)

## 0.10.1

### Patch Changes

- Updated dependencies [[`6526e13`](https://github.com/softistx/nxgt-janus/commit/6526e135ca4983c0e4eeffba8b3ad61a49bd86f2), [`75c2914`](https://github.com/softistx/nxgt-janus/commit/75c2914b4385713063ccbe46d2281428277205b2), [`0f3f0e5`](https://github.com/softistx/nxgt-janus/commit/0f3f0e5816dc7dfce8d148f0dfaeced5f32b8160)]:
  - @softistx/janus@0.59.0
  - @softistx/janus-oauth@0.10.2

## 0.10.0

### Minor Changes

- [#711](https://github.com/softistx/nxgt-janus/pull/711) [`f66c326`](https://github.com/softistx/nxgt-janus/commit/f66c3269bbb684b2b182cd255acfe0fbf86a5017) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add destructive, idempotent partition purges: `purgeMongoOAuthPartition(db, { partition, signingKeys? })` removes a partition's clients, requests, codes, grants, access tokens, refresh tokens and signing keys, and `purgeMongoStoresPartition(db, { partition })` / `purgeMongoInvitationsPartition(db, { partition, collection? })` its users, sessions, tokens, social links, passkeys and invitations. Each answers the count deleted per collection, refuses a missing or empty `partition`, and never touches the default layout or another partition.

## 0.9.0

### Minor Changes

- [#707](https://github.com/softistx/nxgt-janus/pull/707) [`3c3e486`](https://github.com/softistx/nxgt-janus/commit/3c3e4860973d4941acadd096f4eb60f4544811a2) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The OAuth store lists clients and a client's grants, and revokes by client, for an admin console ([#706](https://github.com/softistx/nxgt-janus/issues/706)). New optional `OAuthStore` methods `listClients({ cursor, limit })`, `listClientGrants(clientId, { cursor, limit })` (both answer `{ items, nextCursor }`) and `revokeClientGrants(clientId, at)`, implemented by the memory and MongoDB stores and tried by the conformance suite; an `OAuthClientRecord` carries an optional `grantTypes`, which dynamic registration and `createClient` record; and `oauth.grants` gains `listClients`, `listForClient` and `revokeForClient`. Existing stores keep working. The MongoDB store adds a `clientId` index on grants, access tokens and refresh tokens: run `syncMongoOAuth(db)`.

### Patch Changes

- Updated dependencies [[`e1f3f59`](https://github.com/softistx/nxgt-janus/commit/e1f3f5946d984934d9ccab367aa78c0bef2fefeb), [`3c3e486`](https://github.com/softistx/nxgt-janus/commit/3c3e4860973d4941acadd096f4eb60f4544811a2)]:
  - @softistx/janus-oauth@0.10.0

## 0.8.8

### Patch Changes

- Updated dependencies [[`3cc1970`](https://github.com/softistx/nxgt-janus/commit/3cc1970c3c02644557b4c905e324d644aa0df61c)]:
  - @softistx/janus@0.58.0
  - @softistx/janus-oauth@0.9.3

## 0.8.7

### Patch Changes

- Updated dependencies [[`8422bd9`](https://github.com/softistx/nxgt-janus/commit/8422bd907dc35632bce7486dff8a204ba9296f05), [`c9fb89d`](https://github.com/softistx/nxgt-janus/commit/c9fb89d84a185790f674acc676558d6d1aa2150a)]:
  - @softistx/janus@0.57.0
  - @softistx/janus-oauth@0.9.2

## 0.8.6

### Patch Changes

- Updated dependencies [[`75c2628`](https://github.com/softistx/nxgt-janus/commit/75c2628a9a00706f857c2b49ab8f22d9bbd24bcf)]:
  - @softistx/janus@0.56.0
  - @softistx/janus-oauth@0.9.1

## 0.8.5

### Patch Changes

- Updated dependencies [[`ec46d94`](https://github.com/softistx/nxgt-janus/commit/ec46d94e7ed28c7fb12c2dcdcb882d7efc5352b5)]:
  - @softistx/janus-oauth@0.9.0

## 0.8.4

### Patch Changes

- Updated dependencies [[`6d88c18`](https://github.com/softistx/nxgt-janus/commit/6d88c18990daf2763cd7bfa48a39c8f7ba25f063)]:
  - @softistx/janus@0.55.0
  - @softistx/janus-oauth@0.8.4

## 0.8.3

### Patch Changes

- Updated dependencies [[`d0f2604`](https://github.com/softistx/nxgt-janus/commit/d0f2604bb71e947bc0612d65a8ed78217c35b74a), [`ef5450e`](https://github.com/softistx/nxgt-janus/commit/ef5450eb52ffa159540379cdfb152ab3e775f57a)]:
  - @softistx/janus@0.54.0
  - @softistx/janus-oauth@0.8.3

## 0.8.2

### Patch Changes

- Updated dependencies [[`2e43c66`](https://github.com/softistx/nxgt-janus/commit/2e43c66891cbfe6564183c794ec205168e78281b), [`7332dcf`](https://github.com/softistx/nxgt-janus/commit/7332dcf89946f18a7ba6b8cdbfd6cb18d650b28b)]:
  - @softistx/janus@0.53.0
  - @softistx/janus-oauth@0.8.2

## 0.8.1

### Patch Changes

- Updated dependencies [[`855ea05`](https://github.com/softistx/nxgt-janus/commit/855ea05e434c2361b21b986c88ab779e6375832d)]:
  - @softistx/janus@0.52.0
  - @softistx/janus-oauth@0.8.1

## 0.8.0

### Minor Changes

- [#646](https://github.com/softistx/nxgt-janus/pull/646) [`da9d12e`](https://github.com/softistx/nxgt-janus/commit/da9d12e1703f2c3db5a2d6b1f3723875772acc13) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `createMongoSigningKeys` implements `findCurrentKey(now)`: one `findOne` on the `current` key (the `partition, status` index), decrypting that record only, so a corrupt or foreign-sealed `next` or `retired` key no longer stops signing. Needs the `@softistx/janus-oauth` release with `findCurrentKey`. Refs [#631](https://github.com/softistx/nxgt-janus/issues/631).

### Patch Changes

- Updated dependencies [[`da9d12e`](https://github.com/softistx/nxgt-janus/commit/da9d12e1703f2c3db5a2d6b1f3723875772acc13)]:
  - @softistx/janus-oauth@0.8.0

## 0.7.0

### Minor Changes

- [#635](https://github.com/softistx/nxgt-janus/pull/635) [`af6adba`](https://github.com/softistx/nxgt-janus/commit/af6adba2e591e234e72b344a0e40965c705c1328) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The collections persist the optional OpenID Connect fields of `@softistx/janus-oauth`: `nonce` on requests, codes and tokens, `authTime`, `amr` and `acr` on codes and tokens, and a client's `tokenEndpointAuthMethod` and `secretHash`. Optional and absent when not given, so existing documents read back unchanged. Refs [#556](https://github.com/softistx/nxgt-janus/issues/556).

### Patch Changes

- Updated dependencies [[`af6adba`](https://github.com/softistx/nxgt-janus/commit/af6adba2e591e234e72b344a0e40965c705c1328)]:
  - @softistx/janus-oauth@0.7.0

## 0.6.0

### Minor Changes

- [#633](https://github.com/softistx/nxgt-janus/pull/633) [`865f8dc`](https://github.com/softistx/nxgt-janus/commit/865f8dcae69ea50fdf694262c13efb6bab5ea75c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `createMongoOAuth(db, { partition })` keeps several issuers' stores in one database (opt-in): the same store over partitioned collections (`oauthPartitioned*`, created by `syncMongoOAuthPartitioned(db)`), where each document carries its `partition`, its `_id` is `JSON.stringify([partition, id])` like the signing keys', and every non-TTL index starts with `partition`, the grant's unique index included. Without `partition` nothing changes: the collections, the documents and the indexes are exactly what they were. `docs/guide/partitions.md` has the migration for a deployment that opts in. Refs [#555](https://github.com/softistx/nxgt-janus/issues/555).

### Patch Changes

- Updated dependencies [[`38b9b41`](https://github.com/softistx/nxgt-janus/commit/38b9b4152c7db81aec646a84fd8e7fbebea61ff3)]:
  - @softistx/janus-oauth@0.6.0

## 0.5.0

### Minor Changes

- [#576](https://github.com/softistx/nxgt-janus/pull/576) [`9cd682e`](https://github.com/softistx/nxgt-janus/commit/9cd682e67c8bf851442b1b7258b6b0063b0e20ce) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `createMongoSigningKeys(db, { encryptionKey, partition? })`: the `SigningKeyStore` of `@softistx/janus-oauth` over MongoDB, for JWT access tokens. Private JWKs are encrypted with AES-256-GCM (WebCrypto, a fresh 12-byte IV per record, the partition and `kid` as additional data), so no private member is stored in the clear; `encryptionKey` is 32 bytes, checked at wiring. A key that does not decrypt throws `StoreFailure` from `findKeys`; `findPublicKeys` reads the public fields only and never decrypts. The `oauthSigningKeys` collection has a TTL index on `publishUntil`, so retired keys past publication are dropped by MongoDB. Adds the `oauthSigningKeys` collection (a seventh in `oauthCollections` and `syncMongoOAuth`; the sync creates it). Refs [#504](https://github.com/softistx/nxgt-janus/issues/504), fixes [#554](https://github.com/softistx/nxgt-janus/issues/554).

### Patch Changes

- Updated dependencies [[`0f7d6c7`](https://github.com/softistx/nxgt-janus/commit/0f7d6c7b7b4a4d835f2ea9d7021934496c4c2cb3), [`b5bf158`](https://github.com/softistx/nxgt-janus/commit/b5bf1587a94155f8eb8f46a57a2b09187c30d999)]:
  - @softistx/janus-oauth@0.5.0

## 0.4.9

### Patch Changes

- Updated dependencies [[`43e80ce`](https://github.com/softistx/nxgt-janus/commit/43e80cedb75be2b57ff2b0e22393bf762eeb09eb)]:
  - @softistx/janus@0.51.0
  - @softistx/janus-oauth@0.4.13

## 0.4.8

### Patch Changes

- Updated dependencies [[`4d06e5e`](https://github.com/softistx/nxgt-janus/commit/4d06e5e12ec15bc59d7e99b4020593f88dd27ffc)]:
  - @softistx/janus@0.50.0
  - @softistx/janus-oauth@0.4.11

## 0.4.7

### Patch Changes

- Updated dependencies [[`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268)]:
  - @softistx/janus@0.49.0
  - @softistx/janus-oauth@0.4.10

## 0.4.6

### Patch Changes

- Updated dependencies [[`55f2f3f`](https://github.com/softistx/nxgt-janus/commit/55f2f3f2a589cf11b25d6af7275e8cee231ea481), [`9570691`](https://github.com/softistx/nxgt-janus/commit/9570691233cf68b3fb986ae52692b7473f5a4ad7)]:
  - @softistx/janus@0.48.0
  - @softistx/janus-oauth@0.4.9

## 0.4.5

### Patch Changes

- Updated dependencies [[`37df454`](https://github.com/softistx/nxgt-janus/commit/37df454839b3ffb2c35a26e32189720ade4be775), [`2bf2fcb`](https://github.com/softistx/nxgt-janus/commit/2bf2fcbd557caab29ccc716b0efc295e7901a915), [`8e176af`](https://github.com/softistx/nxgt-janus/commit/8e176af2be6e5899efeaff59ba049c81187af9d8), [`6b2b94c`](https://github.com/softistx/nxgt-janus/commit/6b2b94cc4192b875aac437233d5bba05c2eb066e)]:
  - @softistx/janus@0.47.0
  - @softistx/janus-oauth@0.4.7

## 0.4.4

### Patch Changes

- Updated dependencies [[`fd9bd79`](https://github.com/softistx/nxgt-janus/commit/fd9bd79b0ae1e640d5141bc57e46d57faaea995d)]:
  - @softistx/janus@0.46.0
  - @softistx/janus-oauth@0.4.6

## 0.4.3

### Patch Changes

- Updated dependencies [[`61fea02`](https://github.com/softistx/nxgt-janus/commit/61fea02ea3be04ac9c163ff5d11a27b1f95fb629), [`97b157d`](https://github.com/softistx/nxgt-janus/commit/97b157d6f6971da03bfb65c4b80bc9668f7eec51)]:
  - @softistx/janus@0.45.0
  - @softistx/janus-oauth@0.4.4

## 0.4.2

### Patch Changes

- Updated dependencies [[`fd7e81e`](https://github.com/softistx/nxgt-janus/commit/fd7e81e365752293e303f72db0501c0d56b3a9a6), [`c4a0c2d`](https://github.com/softistx/nxgt-janus/commit/c4a0c2dd3182a0e703ec8b191eb9f682b3b1f7af)]:
  - @softistx/janus@0.44.0
  - @softistx/janus-oauth@0.4.2

## 0.4.1

### Patch Changes

- Updated dependencies [[`029d3d4`](https://github.com/softistx/nxgt-janus/commit/029d3d4848a603f43afedc3321c25557dcdecd04), [`226ea08`](https://github.com/softistx/nxgt-janus/commit/226ea08337a823386492a6f7d9f3fab209d6176d), [`a6ab575`](https://github.com/softistx/nxgt-janus/commit/a6ab5752b373b1f2b300b0142f5161ceaa1fadd6)]:
  - @softistx/janus@0.43.0
  - @softistx/janus-oauth@0.4.1

## 0.4.0

### Minor Changes

- [#468](https://github.com/softistx/nxgt-janus/pull/468) [`cded6ac`](https://github.com/softistx/nxgt-janus/commit/cded6ace0fb0c85a71c78aef6b232a428e468197) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Breaking for a custom OAuthStore**: it must implement `revokeGrantsByResource` (`assertOAuthStore` checks it).
  
  Add `OAuthStore.revokeGrantsByResource(selector, at, { dryRun })`: revokes every standing grant, access token and refresh token whose resource equals (or differs from) a given one, answers the counts, counts without writing under `dryRun`, and changes nothing the second time. The selector is `{ equals }` or `{ differs }`, exactly one key and a string: anything else is a `TypeError`, not a `StoreFailure`. New types `OAuthResourceSelector` and `OAuthResourceRevocation`. Implemented in the memory and MongoDB stores and covered by the conformance suite. Fixes [#467](https://github.com/softistx/nxgt-janus/issues/467).

### Patch Changes

- Updated dependencies [[`cded6ac`](https://github.com/softistx/nxgt-janus/commit/cded6ace0fb0c85a71c78aef6b232a428e468197)]:
  - @softistx/janus-oauth@0.4.0

## 0.3.5

### Patch Changes

- Updated dependencies [[`519f5a7`](https://github.com/softistx/nxgt-janus/commit/519f5a74d99604830a7b7b5a8c5f596f50ee3946), [`79654ce`](https://github.com/softistx/nxgt-janus/commit/79654ce888d6ce6974d078055c69b476550d1753), [`a1d3caf`](https://github.com/softistx/nxgt-janus/commit/a1d3caf90f182772792e0a0450739beaf68db5d0), [`f61b81a`](https://github.com/softistx/nxgt-janus/commit/f61b81aa10d32c0a5667b75757249338a2a68183)]:
  - @softistx/janus@0.42.0
  - @softistx/janus-oauth@0.3.7

## 0.3.4

### Patch Changes

- Updated dependencies [[`2c7cd4b`](https://github.com/softistx/nxgt-janus/commit/2c7cd4bda7b6450788edfe63b40adc22992eeaf9)]:
  - @softistx/janus@0.41.0
  - @softistx/janus-oauth@0.3.6

## 0.3.3

### Patch Changes

- Updated dependencies [[`4ad42ff`](https://github.com/softistx/nxgt-janus/commit/4ad42ffdc21b84b0a27254eef8d3e07ce0ef3233)]:
  - @softistx/janus@0.40.0
  - @softistx/janus-oauth@0.3.4

## 0.3.2

### Patch Changes

- [#400](https://github.com/softistx/nxgt-janus/pull/400) [`f07fb55`](https://github.com/softistx/nxgt-janus/commit/f07fb55412fda5ee5d961b16447878931442e96c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `createMongoOAuth(undefined)` and `createMongoOAuth(null)` now throw a `TypeError` that names the missing `Db`, instead of an obscure driver error.

## 0.3.1

### Patch Changes

- Updated dependencies [[`f28f648`](https://github.com/softistx/nxgt-janus/commit/f28f64853b63e936e1c33e9b515fd9bcad793dab), [`a123440`](https://github.com/softistx/nxgt-janus/commit/a123440b05f742b3ac56dbc20c07a8f62cef8a1f)]:
  - @softistx/janus-oauth@0.3.3
  - @softistx/janus@0.39.0

## 0.3.0

### Minor Changes

- [#384](https://github.com/softistx/nxgt-janus/pull/384) [`90b007e`](https://github.com/softistx/nxgt-janus/commit/90b007eb34d3703ec0caf1312857bb72cabd5e2f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - BREAKING: depends on `@softistx/mongo` from GitHub Packages in place of the `@nxgt/*` packages of the same names. Install the `@softistx/*` package(s) and drop the `@nxgt/*` one(s), then change your imports; the peer floor is raised to the `@softistx` release listed in `peerDependencies`.

### Patch Changes

- Updated dependencies [[`bc217b5`](https://github.com/softistx/nxgt-janus/commit/bc217b58b10f10df63a2a757ae2ceddbb2f4d1fd)]:
  - @softistx/janus@0.38.1
  - @softistx/janus-oauth@0.3.2

## 0.2.1

### Patch Changes

- Updated dependencies [[`e6431dc`](https://github.com/softistx/nxgt-janus/commit/e6431dc3ac7a161db229badedefb984047fb3944), [`30d0805`](https://github.com/softistx/nxgt-janus/commit/30d080504ba4248849ec5c1e0096625db7a04459)]:
  - @softistx/janus@0.38.0
  - @softistx/janus-oauth@0.3.1

## 0.2.0

### Minor Changes

- [#367](https://github.com/softistx/nxgt-janus/pull/367) [`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Renamed from its @nxgt/ name; published to GitHub Packages (private).

### Patch Changes

- Updated dependencies [[`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c)]:
  - @softistx/janus@0.37.0
  - @softistx/janus-oauth@0.3.0

## 0.1.1

### Patch Changes

- Updated dependencies [[`5933354`](https://github.com/softistx/nxgt-janus/commit/59333544f98ba037043356f12b168e1f4b2abf18)]:
  - @nxgt/janus-oauth@0.2.0

## 0.1.0

### Minor Changes

- [#333](https://github.com/softistx/nxgt-janus/pull/333) [`c7fb5ee`](https://github.com/softistx/nxgt-janus/commit/c7fb5eeaa0b2e98602f8f1b26071806f182741fd) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The first release: the MongoDB store for `@nxgt/janus-oauth` on `@nxgt/mongo`. `createMongoOAuth(db)` implements the `OAuthStore` port with single-document atomic spends of codes and refresh tokens and a transaction for rotation; `syncMongoOAuth(db)` creates the collections, validators and TTL indexes. It passes the `@nxgt/janus-oauth/conformance` suite against a real `mongod`, outages included. Needs a replica set or sharded cluster.

### Patch Changes

- Updated dependencies [[`c7fb5ee`](https://github.com/softistx/nxgt-janus/commit/c7fb5eeaa0b2e98602f8f1b26071806f182741fd)]:
  - @nxgt/janus-oauth@0.1.0
