# @nxgt/janus-oauth

## 0.42.0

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

## 0.41.1

### Patch Changes

- [#1253](https://github.com/softistx/janus/pull/1253) [`68b8f6f`](https://github.com/softistx/janus/commit/68b8f6f2456209889e37bdddebf06275ccc4ea24) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The refresh grant no longer answers `invalid_target` to a `resource` that only
  adds a query to the one the token was issued for, as a client does when it
  refreshes with its configured address. What is issued is unchanged: the tokens
  and their audience stay for the resource already held. Everything before the
  first `?` must match character for character, a `#` is refused, and a resource
  that has a query of its own still accepts only itself. A value the server lists
  as a resource of its own is never taken for the held one. A malformed query (a
  space, a non-ASCII character, `"`, `<`, `>` or a broken `%` escape) stays
  `invalid_target`. `/authorize` and the code exchange are unchanged.

## 0.41.0

### Minor Changes

- [#1247](https://github.com/softistx/janus/pull/1247) [`186917d`](https://github.com/softistx/janus/commit/186917d7c0a3162ff8d7dd96b9fa98f8d584ee5b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `lifetimes.refreshReuseGrace`, off by default. A refresh token shown again
  within that time of its rotation (at most `'60s'`) is answered with a new pair in
  the same grant instead of revoking the grant, so two concurrent refreshes of one
  client no longer sign it out. The reuse is still reported as
  `oauth.refresh.reused`, with `data.tolerated: true`.
  
  At most 20 uses of one spent token are tolerated; the next one revokes the grant.
  
  The cost: whoever holds a copy of the token and uses it inside the window gets a
  chain of their own, which can last until `refreshTokenMax`. Neither side then
  presents a spent token, so later reuse detection no longer exposes that copy;
  revoking the grant ends every chain. Set the smallest window that covers the
  client's real races, a few seconds, and watch the tolerated events.
  
  The option needs a store with the new optional `claimRefreshReuse` (the memory
  store and `@softistx/janus-oauth-mongo` have it): over one without,
  `createOAuthServer` throws a `TypeError`. A custom store adds it as one
  conditional update. Without the option nothing changes, and no record needs
  migrating.

### Patch Changes

- [#1249](https://github.com/softistx/janus/pull/1249) [`f72f1ea`](https://github.com/softistx/janus/commit/f72f1eacc6f5171f8e8166fd4159fb3d41e55c5d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The type declarations now resolve under `"moduleResolution": "nodenext"` (and
  `"node16"`) as well as `"bundler"`: their relative imports carry the `.js` Node
  needs. Declaration maps (`.d.ts.map`) no longer ship. The API does not change,
  and there is nothing to adapt.
  
  `@softistx/mail` and `@softistx/telemetry` do not yet ship declarations that
  resolve under `nodenext`: with `janus-mail` or `janus-telemetry`, keep
  `bundler` if `skipLibCheck` is off.
- Updated dependencies [[`f72f1ea`](https://github.com/softistx/janus/commit/f72f1eacc6f5171f8e8166fd4159fb3d41e55c5d)]:
  - @softistx/janus@0.102.1
  - @softistx/janus-graphql@0.40.1

## 0.40.1

### Patch Changes

- Updated dependencies [[`2f37188`](https://github.com/softistx/janus/commit/2f371884c829a483d2e634d999e3bfda1d12a4f8)]:
  - @softistx/janus-graphql@0.40.0

## 0.40.0

### Minor Changes

- [#1242](https://github.com/softistx/janus/pull/1242) [`ed86f1c`](https://github.com/softistx/janus/commit/ed86f1c232e8046bacba8f4686237ade2ad6e565) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `AuthorizationView`, `OAuthDeviceRequestView` and the `approval.request` given to
  `beforeApprove` and `approveOptions` now carry `createdAt`, when the pending
  request was made. For a pushed request (PAR) it is the time `/authorize`
  redeemed the `request_uri`, not the time of the push.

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

## 0.39.0

### Minor Changes

- [#1240](https://github.com/softistx/janus/pull/1240) [`aaa4fdc`](https://github.com/softistx/janus/commit/aaa4fdc6318e4990626a32043ed2b22e3405e7b5) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Hardening: ending a grant no longer depends on reading its stored authorization details. `oauth.grants.list` answers an unreadable grant with `authorizationDetails: []` and the new field `detailsUnreadable: true` (GraphQL: `OAuthConnectedApp.detailsUnreadable`), as do `grants.listForClient` and `grants.listBound`: treat it as holding more than any grant you compare it with, and offer to revoke it. `grants.revoke`, `revokeAllBound`, `grants.undoApproval` and the replay of a spent refresh token (which now revokes before the grant is read) work over it; refresh, token issue and consent still fail. Store adapters may honour the optional `{ markUnreadable: true }` argument of `findGrant` and `listUserGrants` (`OAuthGrantReadOptions`, `OAuthGrantSummary`); `listClientGrants` and `listBoundGrants` may answer marked grants; a store that ignores it behaves as before. If you extract GraphQL operations or compare the schema, `OAuthConnectedApp` gains a field.

## 0.38.0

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

## 0.37.3

### Patch Changes

- Updated dependencies [[`7826cf6`](https://github.com/softistx/janus/commit/7826cf6131936746538ae9ee5356f84627a420b6)]:
  - @softistx/janus@0.102.0
  - @softistx/janus-graphql@0.39.7

## 0.37.2

### Patch Changes

- Updated dependencies [[`6337a68`](https://github.com/softistx/janus/commit/6337a68c1ef81392be40f30f8d73f2c866ebe275)]:
  - @softistx/janus@0.101.0
  - @softistx/janus-graphql@0.39.6

## 0.37.1

### Patch Changes

- Updated dependencies [[`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4), [`c21041b`](https://github.com/softistx/janus/commit/c21041b5fd4f89cefd81d4e20ead7445d014658f), [`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4)]:
  - @softistx/janus@0.100.0
  - @softistx/janus-graphql@0.39.5

## 0.37.0

### Minor Changes

- [#1217](https://github.com/softistx/janus/pull/1217) [`5a9dcb1`](https://github.com/softistx/janus/commit/5a9dcb115777c98fc1eb4b9c28f29277b4dfe3be) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `approve` and `approveDevice` accept `authTime: null`: the authentication time is unknown. The code and the tokens then carry none, so no `auth_time` reaches the ID Token, the `accessTokens.claims` or the `tokenResponse` hook, instead of the session's `authenticatedAt`. `approveOptions` (GraphQL) may answer it too. Leaving `authTime` out keeps the current default.
  
  A request that sent `max_age` requires `auth_time`, so approving it with `authTime: null` is refused with an `OAuthError` of code `unmet_authentication_requirements` (`BAD_USER_INPUT` through GraphQL); the request stays pending, to be approved after a new authentication or denied. `OAuthErrorCode` gains that code: add it to a `switch` or a `Record` that must cover every one.

## 0.36.4

### Patch Changes

- [#1212](https://github.com/softistx/janus/pull/1212) [`959edb6`](https://github.com/softistx/janus/commit/959edb6e07a758dce239e129145da60cf0b5fd45) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The conformance suites date their records a century ahead. A store with a TTL
  monitor, such as MongoDB's, could delete a record whose expiry the real clock
  had passed in the middle of a case, so a case failed now and then. The suites'
  API is unchanged: every time is still passed in explicitly, and the order
  between the dates is the same.
- Updated dependencies [[`959edb6`](https://github.com/softistx/janus/commit/959edb6e07a758dce239e129145da60cf0b5fd45)]:
  - @softistx/janus@0.99.1

## 0.36.3

### Patch Changes

- Updated dependencies [[`d1098c5`](https://github.com/softistx/janus/commit/d1098c5b860144048da22348c8c6418471589cbe)]:
  - @softistx/janus@0.99.0
  - @softistx/janus-graphql@0.39.4

## 0.36.2

### Patch Changes

- Updated dependencies [[`7ec09fd`](https://github.com/softistx/janus/commit/7ec09fdf2c5185b3bead8cd39e62e6cccb92ab0b)]:
  - @softistx/janus@0.98.0
  - @softistx/janus-graphql@0.39.3

## 0.36.1

### Patch Changes

- Updated dependencies [[`74f98cf`](https://github.com/softistx/janus/commit/74f98cf79fdb520f63a059da512f4925d441dcbb)]:
  - @softistx/janus@0.97.0
  - @softistx/janus-graphql@0.39.2

## 0.36.0

### Minor Changes

- [#1189](https://github.com/softistx/janus/pull/1189) [`d8a4463`](https://github.com/softistx/janus/commit/d8a4463bd5ab0cbd23255cdf1c905345e2c258a9) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Revoking an OAuth grant is final. Approving again after a revocation (or with a narrower or differently bound consent) now opens a new grant under a new id instead of re-opening the revoked one, so a code, a refresh token, an access token or a device authorization issued before the revocation is refused and never stands again. `upsertGrant` of the memory and MongoDB stores replaces a revoked grant by a new one (a standing grant still keeps its id), `approveDevice` names a new grant when the standing one is revoked or narrowed, and the store conformance suite replaces `grants.reopenRevoked` and `grants.upsertKeepsIdentity` with `grants.upsertReplacesRevoked` and `grants.upsertRevokedNewId`. A custom store must do the same: never clear `revokedAt` in `upsertGrant`. A first code issued before a narrower re-consent is now refused (`invalid_grant`) instead of answering the narrower scope. Artifacts without any new field keep working: nothing changes in stored data. The revoked grant row is deleted on the new approval, so `grants.revoke(user, oldId)` then answers `false` and its history is gone; `revokeGrant` still closes the tokens stored under the old id. A code issued before its grant's `createdAt` is refused too, `approveDevice` offers a new id when it updates a standing grant, and the MongoDB `upsertGrant` never clears `revokedAt` under a concurrent revoke. A store keeps an offered id only when no row holds it; an upsert that finds the removed id offered again answers whatever is stored, so the store relies on its caller never offering the id of a grant that may be revoked, and the server offers a new id whenever it updates a standing grant.

## 0.35.11

### Patch Changes

- Updated dependencies [[`90870e6`](https://github.com/softistx/janus/commit/90870e6d47f9334ce27c5b7c407602d53cb65c07)]:
  - @softistx/janus@0.96.0
  - @softistx/janus-graphql@0.39.1

## 0.35.10

### Patch Changes

- Updated dependencies [[`29e44f7`](https://github.com/softistx/janus/commit/29e44f71f553cc20abad0dbe3f220f59b444972c)]:
  - @softistx/janus@0.95.0
  - @softistx/janus-graphql@0.39.0

## 0.35.9

### Patch Changes

- Updated dependencies [[`5fca848`](https://github.com/softistx/janus/commit/5fca848ff32dddf86d5114b60994505676399d0d)]:
  - @softistx/janus@0.94.0
  - @softistx/janus-graphql@0.38.18

## 0.35.8

### Patch Changes

- Updated dependencies [[`73fd292`](https://github.com/softistx/janus/commit/73fd29213c5ec8366a2be61be78f94ebf54ba590)]:
  - @softistx/janus@0.93.0
  - @softistx/janus-graphql@0.38.17

## 0.35.7

### Patch Changes

- Updated dependencies [[`398b5a1`](https://github.com/softistx/janus/commit/398b5a1c5091f34be5b6beca8910e500260a9ee6)]:
  - @softistx/janus@0.92.0
  - @softistx/janus-graphql@0.38.16

## 0.35.6

### Patch Changes

- Updated dependencies [[`5b47c71`](https://github.com/softistx/janus/commit/5b47c7108c65775256178c22e9d3b08033bb2968)]:
  - @softistx/janus@0.91.0
  - @softistx/janus-graphql@0.38.15

## 0.35.5

### Patch Changes

- [#1160](https://github.com/softistx/janus/pull/1160) [`5ec4458`](https://github.com/softistx/janus/commit/5ec4458c18307b89cfb7363ee2082d4d4bde2200) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Raise the `jose` dependency range to `^6.3.1` (`janus-oauth`, `janus-oidc`) and `@simplewebauthn/server` to `^14.2.0` (`janus-passkeys`).

## 0.35.4

### Patch Changes

- Updated dependencies [[`b834a9f`](https://github.com/softistx/janus/commit/b834a9f76d7e7dc406b0c363ad18aa9ce0ae481a)]:
  - @softistx/janus@0.90.0
  - @softistx/janus-graphql@0.38.14

## 0.35.3

### Patch Changes

- [#1152](https://github.com/softistx/janus/pull/1152) [`d962b5e`](https://github.com/softistx/janus/commit/d962b5e7af3a239467f2dce3b20053c7ad2db973) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Raise the `jose` dependency range to `^6.3.0`.

## 0.35.2

### Patch Changes

- [#1132](https://github.com/softistx/janus/pull/1132) [`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Publish on npmjs with public access: no token or scope mapping is needed to install. The published tarballs no longer carry the declaration files of the conformance fixtures.
- Updated dependencies [[`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549)]:
  - @softistx/janus@0.89.3
  - @softistx/janus-graphql@0.38.13

## 0.35.1

### Patch Changes

- [#1127](https://github.com/softistx/janus/pull/1127) [`e8d09a6`](https://github.com/softistx/janus/commit/e8d09a661baec5f2440af5146e051a68a275d56e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Bump `jose` to ^6.2.19.
- Updated dependencies [[`8614cdc`](https://github.com/softistx/janus/commit/8614cdc77c98c4bdea38e9916db3de35ab9f22d0)]:
  - @softistx/janus@0.89.2

## 0.35.0

### Minor Changes

- [#1125](https://github.com/softistx/janus/pull/1125) [`ed166b2`](https://github.com/softistx/janus/commit/ed166b2cc8898bf42b9131ab75bb3eb4be8c9bcf) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The OAuth store has an optional `listGrantsBySid(sid, now)` capability: the grants (`{ grantId, clientId }`, in id order, once each) that hold a standing token issued under a session `sid`, so back-channel logout can fan out one logout token per client of a session instead of sending subject-only tokens and skipping the clients that require a `sid`. The memory store and `@softistx/janus-oauth-mongo` implement it (MongoDB: a partial `sid` index on both token collections, created by `syncMongoOAuth`; run it after upgrading); two conformance cases (`grants.listBySid`, `grants.listBySidStanding`) and an outage case cover it, and a store without it passes them untried. `OAuthSessionGrant` and `OAuthSessionGrants` are exported. The janus-oidc back-channel logout guide shows the recipe. Fixes [#1124](https://github.com/softistx/janus/issues/1124).

## 0.34.0

### Minor Changes

- [#1119](https://github.com/softistx/janus/pull/1119) [`a402dd8`](https://github.com/softistx/janus/commit/a402dd810cf64901c0fdcb042420bc46ea9719f1) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `sid` in ID Tokens, so Back-Channel Logout can advertise session support. `@softistx/janus-oauth` gains an optional `sid` on `OAuthOpenIdFields` and on `ApproveOptions` (`approve`, `approveDevice`, and the GraphQL `approveOptions`); it defaults to the janus session id of the `Authenticated` that `consent()` answered, and travels from the code to the access and refresh tokens like `authTime`, `amr` and `acr`. `OAuthTokenResponseContext` exposes it. `@softistx/janus-oidc` puts it in the ID Token as `sid` (on a refresh too), reserves the `sid` claim so `claims()` cannot forge it, lists it in `claims_supported`, and discovery now publishes `backchannel_logout_session_supported: true` beside `backchannel_logout_supported`, so clients that registered `backchannel_logout_session_required` are reached when `backchannelLogout` gets the same `sid`. An approval made with a bare user (no `Authenticated`) carries none. [#1112](https://github.com/softistx/janus/issues/1112)
  
  Migration:
  
  - `@softistx/janus-oauth-mongo`: run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` in the partitioned layout) before deploying, or the older validators refuse the new `sid` field on codes, tokens and device authorizations (code 121).
  - A third-party store must keep the optional `sid` on codes, access and refresh tokens and an approved device authorization, and pass the extended conformance cases `codes.openIdRoundTrip`, `tokens.openIdRoundTrip` and `device.approve`.
  - A `claims()` function that returned `sid` now has it dropped, as `acr` is.
  - Not included: deriving the `clientIds` of a session from its grants (a follow-up).

## 0.33.0

### Minor Changes

- [#1115](https://github.com/softistx/janus/pull/1115) [`5dbf0f0`](https://github.com/softistx/janus/commit/5dbf0f02dabf0a114b63ec9c9945b6885bb9b49c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Export `backchannelUriProblem(uri)`, the back-channel logout URI rule that `/register` and `createClient` already apply. It returns the problem as a word or `null`, like `redirectUriProblem`, so an application can check a URI before it registers a client.

## 0.32.0

### Minor Changes

- [#1111](https://github.com/softistx/janus/pull/1111) [`b3bb7d1`](https://github.com/softistx/janus/commit/b3bb7d160eaff531353cc26475834d8997d46eec) Thanks [@SteveGT96](https://github.com/SteveGT96)! - OpenID Connect Back-Channel Logout 1.0: `createOidcProvider({ backchannelLogout })` adds `provider.backchannelLogout(oauth, { subject, sid?, clientIds, keys? })`, which signs a logout token (`typ: logout+jwt`, `events`, `sub` and/or `sid`, 2 minutes, never a `nonce`) with the issuer's current key and POSTs it, form-encoded, to each client's `backchannel_logout_uri` with a timeout, bounded retries and a concurrency of 8 through an address-guarded `fetch` by default (private, loopback and link-local addresses are refused; `allowPrivateAddresses: true` or your own `fetch` replaces it). It answers one result per client (`delivered`, `failed` or `skipped`) and never throws for one client's failure. Discovery then publishes `backchannel_logout_supported`, not `backchannel_logout_session_supported`: the ID Tokens carry no `sid`, so a `backchannel_logout_session_required` client is skipped unless you issue the `sid` through `claims()` and pass it. A result's `error` is a fixed word (`network`, `timeout`, `status <n>`, `store`, `signing`, `invalid uri`, `blocked`; a URI the guard refuses is `blocked`: final for a refused address, host or port, and a name that does not resolve is retried first), `@softistx/janus-oauth` exports the guard as `createGuardedFetch` (options `GuardedFetchOptions`: `resolve`, `transport`, `allowHosts`, `allowPorts`), and its pinned transport now sends a string, bytes (any `ArrayBuffer` view) or `URLSearchParams` request body. `allowHosts` entries are checked when the guard or the metadata fetcher is built: an empty entry, a scheme, a path, a port or a bare `*.` is a `TypeError`. `tokenLifetime` is capped at 10 minutes. A client registers `backchannelLogoutUri` (`https:` only, no fragment) and `backchannelLogoutSessionRequired` on the record, `createClient`, and dynamic registration (`backchannel_logout_uri`, `backchannel_logout_session_required`); a client metadata document ignores both. [#1110](https://github.com/softistx/janus/issues/1110)
  
  Migration:
  
  - `@softistx/janus-oauth-mongo`: run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` in the partitioned layout) before deploying, or the older `oauthClients` validator refuses the two new fields (code 121).
  - A third-party client store must keep `backchannelLogoutUri` and `backchannelLogoutSessionRequired` and pass the new conformance case `clients.backchannelLogoutRoundTrip`.
  - `OAuthClientInfo` gains the two optional fields; `OidcProvider` gains `backchannelLogout`, so a hand-built provider double must add it.

## 0.31.2

### Patch Changes

- Updated dependencies [[`55e35a3`](https://github.com/softistx/janus/commit/55e35a3acdac04142a0892775adf6fadbe90894e)]:
  - @softistx/janus@0.89.0
  - @softistx/janus-graphql@0.38.12

## 0.31.1

### Patch Changes

- Updated dependencies [[`3c3a6a8`](https://github.com/softistx/janus/commit/3c3a6a8760f7f46293a28bd19dce4f41201c0b28)]:
  - @softistx/janus@0.88.0
  - @softistx/janus-graphql@0.38.11

## 0.31.0

### Minor Changes

- [#1102](https://github.com/softistx/janus/pull/1102) [`5dc7d50`](https://github.com/softistx/janus/commit/5dc7d50118992f68343e3038253c4ca73458fe99) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `pushedAuthorizationRequests.required` and `dpop.required` also take a function of the client, `(client: OAuthClientInfo) => boolean`, so a server can require PAR or DPoP by default and exempt named clients (an older confidential client, a device or CLI client): `true` requires it of that client, `false` exempts it. A client's own `requirePushedAuthorizationRequests` or `dpopBoundAccessTokens` still adds the requirement, and an unknown client stays required. The function is called per request at `/authorize` and at the code, refresh, device, client credentials and token exchange grants. Discovery advertises `require_pushed_authorization_requests: true` only for `required: true`, and `oauth.pushedAuthorizationRequests.required` and `oauth.dpop.required` read `true` only then (a function reads `false`). Additive: a boolean keeps its meaning.

## 0.30.1

### Patch Changes

- Updated dependencies [[`a729972`](https://github.com/softistx/janus/commit/a729972295c2a399ddade144c9ef16da89fbf82b)]:
  - @softistx/janus@0.87.0
  - @softistx/janus-graphql@0.38.10

## 0.30.0

### Minor Changes

- [#1096](https://github.com/softistx/janus/pull/1096) [`1e103e5`](https://github.com/softistx/janus/commit/1e103e5ddc6dfd0ec717d647296006fb52bc356d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - RP-Initiated Logout 1.0: `createOidcProvider({ endSession: { endSession, confirm, defaultRedirect } })` adds an `end_session_endpoint` (GET and POST, `<issuer>/end-session` or `paths.endSession`), advertised in discovery only when enabled. An `id_token_hint` signed by the issuer is accepted even when expired; `post_logout_redirect_uri` must be registered exactly for the client, otherwise the answer is a 400 `invalid_request` with no redirect and nothing ended. A missing or invalid hint, a valid hint with several audiences and no `client_id` (`ambiguousClient`), or a session of another user (`otherUser`) goes to your `confirm` hook, with the reason `missingHint`, `invalidHint`, `ambiguousClient` or `otherUser`. `@softistx/janus-oauth` gains `postLogoutRedirectUris` on the client record, `createClient`, dynamic registration (`post_logout_redirect_uris`) and metadata documents, `OAuthServer.client(clientId)` (typed by the new `OAuthClientLookup`), and the conformance case `clients.postLogoutRedirectUrisRoundTrip`; `@softistx/janus-oauth-mongo` stores the field.
  
  **Migration**:
  
  1. Run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)`) before deploying, or the older `oauthClients` validator refuses `postLogoutRedirectUris` (code 121).
  2. `OAuthServer` gains a required `client()`: a fake or mock `OAuthServer` must add `client: async () => null` (or delegate to your store), and a store passes the new conformance case `clients.postLogoutRedirectUrisRoundTrip`.
  3. `OAuthClientInfo.postLogoutRedirectUris` is optional (absent means none), so a hand-built `OAuthClientInfo` still compiles.
  
  Nothing else changes for an app that does not set `endSession`. [#1095](https://github.com/softistx/janus/issues/1095)

## 0.29.1

### Patch Changes

- Updated dependencies [[`314f05c`](https://github.com/softistx/janus/commit/314f05cdddd0365c8469d488bbd0f6767d60a5e8)]:
  - @softistx/janus@0.86.0
  - @softistx/janus-graphql@0.38.9

## 0.29.0

### Minor Changes

- [#1089](https://github.com/softistx/janus/pull/1089) [`be69a65`](https://github.com/softistx/janus/commit/be69a65c6acfeac46f147edf18219b4909a01ccb) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `accessTokens.scopes`, a narrow-only hook that sets the scopes of each access token. It receives `{ subject, subjectType?, clientId, audience, scopes }` and returns a subset of `scopes`; the result is the token's `scope` claim and record, and the token response's `scope`. It runs before `claims` on the code, refresh, device code, token exchange and client credentials grants, for opaque and JWT tokens. The result is de-duplicated and sorted alphabetically (the `scope` claim and the response). A scope outside `scopes` throws a `TypeError` (never widened), an empty result answers `invalid_scope`, and a refresh token keeps the grant's scopes as the upper bound. Without the hook nothing changes. Exports `AccessTokenScopesHook` and `AccessTokenScopesContext`.

## 0.28.5

### Patch Changes

- Updated dependencies [[`850d308`](https://github.com/softistx/janus/commit/850d308eb6c1ca3843321b53b2ee3a2743decd8b)]:
  - @softistx/janus@0.85.0
  - @softistx/janus-graphql@0.38.7

## 0.28.4

### Patch Changes

- Updated dependencies [[`6865ebb`](https://github.com/softistx/janus/commit/6865ebb0cbbd7145a25cac65b21016507b2a4f6a)]:
  - @softistx/janus@0.84.0
  - @softistx/janus-graphql@0.38.6

## 0.28.3

### Patch Changes

- Updated dependencies [[`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188)]:
  - @softistx/janus@0.83.0
  - @softistx/janus-graphql@0.38.5

## 0.28.2

### Patch Changes

- Updated dependencies [[`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a)]:
  - @softistx/janus@0.82.0
  - @softistx/janus-graphql@0.38.4

## 0.28.1

### Patch Changes

- Updated dependencies [[`85d4a44`](https://github.com/softistx/janus/commit/85d4a4466a67c3368acced541af9113d0d4fbc8e), [`09fd454`](https://github.com/softistx/janus/commit/09fd454011d5036e821fdddd0c0c1daa29f0d2a0)]:
  - @softistx/janus@0.81.0
  - @softistx/janus-graphql@0.38.2

## 0.28.0

### Minor Changes

- [#1029](https://github.com/softistx/nxgt-janus/pull/1029) [`1581e74`](https://github.com/softistx/nxgt-janus/commit/1581e748de640a345fe7353fef29d11e5f6b3d02) Thanks [@SteveGT96](https://github.com/SteveGT96)! - GraphQL: `oauthResolvers()` types every resolver as a GraphQL resolver `(parent, args, context, info)` instead of `(...args: never[]) => Promise<unknown>`. `Mutation.approveOAuthRequest` takes `ApproveOAuthRequestArgs` and answers `Promise<OAuthDecisionView>` (`{ redirectTo; grantId? }`), so a host can wrap and call it without a cast. `OAuthResolvers` is now generic over the context (`OAuthResolvers<Ctx>`, default `OAuthGraphQLContext`) and `oauthResolvers<Ctx>()` returns it; the admin fields are optional. New type exports: `OAuthFieldResolver`, `OAuthDecisionView`, `OAuthRequestView`, `OAuthConnectedAppView`, `OAuthDeviceRequestView`, `OAuthClientView`, `OAuthScopeView`, `ApproveOAuthRequestArgs`, `ApproveOAuthDeviceRequestArgs`, `OAuthViewerQueryResolvers`, `OAuthViewerMutationResolvers`, `OAuthAdminResolvers`. Fixes [#1028](https://github.com/softistx/nxgt-janus/issues/1028).

## 0.27.5

### Patch Changes

- [#1020](https://github.com/softistx/nxgt-janus/pull/1020) [`a81757a`](https://github.com/softistx/nxgt-janus/commit/a81757a178b5bf659e1ecb1db83793c0b485e981) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Conformance: the `grants.reopenRevoked` case now re-consents as the same user. `grantOf()` mints a fresh `userId` on each call, so the case asked a correct store to re-open a grant under another user and failed.

## 0.27.4

### Patch Changes

- Updated dependencies [[`4e52b62`](https://github.com/softistx/nxgt-janus/commit/4e52b62476fce7ecd051c49d2d52f4406d2439de)]:
  - @softistx/janus-graphql@0.38.0

## 0.27.3

### Patch Changes

- Updated dependencies [[`b037b5e`](https://github.com/softistx/nxgt-janus/commit/b037b5e5c6d29cf1477eadbbfd2933a5cc075373)]:
  - @softistx/janus-graphql@0.37.0

## 0.27.2

### Patch Changes

- Updated dependencies [[`d9d402f`](https://github.com/softistx/nxgt-janus/commit/d9d402fe27931e6dedd17bb8469ee57715de4815)]:
  - @softistx/janus-graphql@0.36.0

## 0.27.1

### Patch Changes

- Updated dependencies [[`2b0dbe9`](https://github.com/softistx/nxgt-janus/commit/2b0dbe96c81b1f88e74588a84e65c45b3d9577fb)]:
  - @softistx/janus@0.80.0
  - @softistx/janus-graphql@0.35.1

## 0.27.0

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

## 0.26.2

### Patch Changes

- Updated dependencies [[`d1f658e`](https://github.com/softistx/nxgt-janus/commit/d1f658e044dd15dc942b0b03c44c2e05a805f9c5)]:
  - @softistx/janus-graphql@0.35.0

## 0.26.1

### Patch Changes

- Updated dependencies [[`4fb5bcf`](https://github.com/softistx/nxgt-janus/commit/4fb5bcfb214d04e3c19abc7c28b5fb67ca29bf5d)]:
  - @softistx/janus@0.79.0
  - @softistx/janus-graphql@0.34.0

## 0.26.0

### Minor Changes

- [#980](https://github.com/softistx/nxgt-janus/pull/980) [`461dc2f`](https://github.com/softistx/nxgt-janus/commit/461dc2f8e26c7af7702432168b09e92f325be551) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `countClients({ source? })`: how many clients a store holds, all of them or those of one source, for a usage quota or a console's total without paging `listClients`. `@softistx/janus-oauth` adds the optional store method `countClients` (memory store, conformance and outage cases), `oauth.grants.countClients()`, the `OAuthClientCountOptions` type and the shared check `oauthClientCountSource()`. `@softistx/janus-oauth-mongo` implements it as one `countDocuments` inside the store's partition, on a new `source` index of the clients collections: run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) after upgrading to create it. Existing third-party stores keep working.

- [#983](https://github.com/softistx/nxgt-janus/pull/983) [`0c7b852`](https://github.com/softistx/nxgt-janus/commit/0c7b8529332b37f7c675763acd6dbfcb2485c18c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Client metadata documents: the fetch connects to the address that was checked, and a port list.
  
  - The default transport connects to one of the addresses that passed the public-address check (each in turn; the timeout covers every attempt together), keeping the host name for SNI, certificate validation and `Host`. The name is not resolved a second time, so a host that answers differently afterwards (DNS rebinding) is not reached. It uses `node:https` and no longer goes through the global `fetch`: a spec that stubbed `globalThis.fetch` injects `metadataDocuments.fetch` instead. It also ignores the `HTTP_PROXY`/`HTTPS_PROXY` variables: behind a mandatory egress proxy, inject a `fetch` that goes through it. With `resolve: false` nothing is checked for a host name and the global `fetch` is still used.
  - An injected `metadataDocuments.fetch` receives the checked addresses as a third argument, `checked.addresses` (type `CheckedAddresses`), to connect to.
  - `metadataDocuments.allowPorts` limits the ports a document may be served on (`[443]` for the standard port; a URL without a port is on 443). A port outside it is refused with the new `MetadataFailure` reason `port_not_allowed`. Default: any port, as before.
  - A `client_id` that writes a port the URL parser drops (`https://host:443/p`, `:0443`, a bare `:`) is refused as `invalid_client_id`: only `https://host/p` names the document.

## 0.25.0

### Minor Changes

- [#971](https://github.com/softistx/nxgt-janus/pull/971) [`d28753d`](https://github.com/softistx/nxgt-janus/commit/d28753ddf3def371d68e660b06e0f88c52f147c3) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Service keys: API keys that belong to an object, outlive their creator and may never expire.
  
  - `@softistx/janus`: `apiKeys.createService(current, { name, owner, scopes, lifetime, details? })`, `listOwned(owner)` and `revokeOwned(owner, id)`, on instances configured with `apiKeys.service: { authorize, maxActive? }`. `'never'` is a `lifetimes` entry that only `createService` takes. A service key has no user (`ApiKeyRecord.userId` and `expiresAt` are nullable, `details` is new) and authenticates to `authenticate(request, { apiKey: true, service: true })` as `via: 'serviceKey'` (`ServiceKeyAuthenticated`); without the option it stays anonymous. New error `API_KEY_REFUSED` (403) when `authorize` says no. The exported conformance specs gain service-key cases; a custom `ApiKeyStore` must keep a null `userId`, a null `expiresAt` and `details`.
  - **Type-level break**: `ApiKey.userId` is now `Id | null` and `expiresAt` is `Date | null` on what `get` and `listBound` answer (a service key has neither), so a consumer that reads them needs a null check. `list`, `create` and `expiring` keep answering `UserApiKey`, with both set.
  - `@softistx/janus-mongo`, `@softistx/janus-drizzle`: store the new shape. **Apply before deploying**: Mongo runs `syncMongoApiKeys(db)` (the old validator refuses a service key; `createService` fails with `STORE_FAILED`); Drizzle applies a migration (`user_id` and `expires_at` nullable, a `details jsonb` column), without which every API-key read and insert fails with `STORE_FAILED`.
  - `@softistx/janus-oauth`: `bearerCaller({ …, serviceKeys: true })` answers a service key as `kind: 'service-key'` with `userId: null`, `scopes`, `bound`, `lastUsedAt` and `details`.
  - `@softistx/janus-graphql`: `useJanus({ apiKey: 'service' })` accepts service keys; `principal()` may answer `via: 'serviceKey'`, and the user guards answer it `FORBIDDEN` (403, `extensions.reason: "serviceKey"`). `boundApiKeys` and `revokeApiKey` treat a service key as not found.
  - `@softistx/janus-telemetry`: knows the `API_KEY_REFUSED` code.

### Patch Changes

- Updated dependencies [[`d28753d`](https://github.com/softistx/nxgt-janus/commit/d28753ddf3def371d68e660b06e0f88c52f147c3), [`84c83a9`](https://github.com/softistx/nxgt-janus/commit/84c83a9f1c169584b378ec62ba26331911ca0306)]:
  - @softistx/janus@0.78.0
  - @softistx/janus-graphql@0.33.0

## 0.24.1

### Patch Changes

- Updated dependencies [[`43fea1d`](https://github.com/softistx/nxgt-janus/commit/43fea1d89aee68d530ec6dcfbca467f43111e8aa), [`43fea1d`](https://github.com/softistx/nxgt-janus/commit/43fea1d89aee68d530ec6dcfbca467f43111e8aa)]:
  - @softistx/janus-graphql@0.32.1
  - @softistx/janus@0.77.0

## 0.24.0

### Minor Changes

- [#958](https://github.com/softistx/nxgt-janus/pull/958) [`f8a1484`](https://github.com/softistx/nxgt-janus/commit/f8a14846610a403f4c8e12271939f2a4e052e404) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The `accessTokens.claims` hook context gains the grant's optional `authTime`, `acr` and `amr`, so a JWT access token can carry `auth_time`, `acr` and `amr` (RFC 9068, RFC 9470). They are not added by default, so existing tokens do not change. Fixes [#952](https://github.com/softistx/nxgt-janus/issues/952).

- [#957](https://github.com/softistx/nxgt-janus/pull/957) [`2b35c41`](https://github.com/softistx/nxgt-janus/commit/2b35c4142ab0890837cd6d6820414285a4290afd) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `oauth.deny(requestId, { error, description })` refuses a pending authorization request with `unmet_authentication_requirements` (RFC 9470, OpenID Connect Core) or another authorization error, redirecting to the client with that error, `state` and `iss`. The default stays `access_denied`. Exports `DenyOptions` and `DenyError`.

### Patch Changes

- Updated dependencies [[`6c8f694`](https://github.com/softistx/nxgt-janus/commit/6c8f694068c68f763329089fb7b35f5a506da395), [`4729f1c`](https://github.com/softistx/nxgt-janus/commit/4729f1c5e7ad4844c10dfd4564cbfbf3fe1d96e7)]:
  - @softistx/janus@0.76.0
  - @softistx/janus-graphql@0.32.0

## 0.23.8

### Patch Changes

- Updated dependencies [[`49dcac4`](https://github.com/softistx/nxgt-janus/commit/49dcac49cdb8bfb3202f7390faf7e763bc927765), [`894273f`](https://github.com/softistx/nxgt-janus/commit/894273ff1f6883a2e75531146eeb1ed147fee420)]:
  - @softistx/janus@0.75.0
  - @softistx/janus-graphql@0.31.0

## 0.23.7

### Patch Changes

- Updated dependencies [[`554b1de`](https://github.com/softistx/nxgt-janus/commit/554b1de85689324f39aeb35929ea080fe82016e7)]:
  - @softistx/janus@0.74.0
  - @softistx/janus-graphql@0.30.2

## 0.23.6

### Patch Changes

- [#935](https://github.com/softistx/nxgt-janus/pull/935) [`d116dec`](https://github.com/softistx/nxgt-janus/commit/d116decfbb9d431e459e008cca9a8cc6add09ae6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - publish to registry.npmjs.org, public; README install section
- Updated dependencies [[`d116dec`](https://github.com/softistx/nxgt-janus/commit/d116decfbb9d431e459e008cca9a8cc6add09ae6), [`22938c0`](https://github.com/softistx/nxgt-janus/commit/22938c0fdcbe3e90c6f8e8ae5e8efa4d38e970fd)]:
  - @softistx/janus-graphql@0.30.1
  - @softistx/janus@0.73.1

## 0.23.5

### Patch Changes

- Updated dependencies [[`26aac2f`](https://github.com/softistx/nxgt-janus/commit/26aac2facd7693466fb08d239354baa4911ed1fd)]:
  - @softistx/janus-graphql@0.30.0

## 0.23.4

### Patch Changes

- [#923](https://github.com/softistx/nxgt-janus/pull/923) [`f85de7b`](https://github.com/softistx/nxgt-janus/commit/f85de7b182dd6e3efedc07a8ec91f7f5c7e20903) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Bump the `jose` dependency range to `^6.2.18`.

## 0.23.3

### Patch Changes

- Updated dependencies [[`c08989d`](https://github.com/softistx/nxgt-janus/commit/c08989dc80995a42b037c17f5273c29970370b6a)]:
  - @softistx/janus@0.73.0
  - @softistx/janus-graphql@0.29.6

## 0.23.2

### Patch Changes

- Updated dependencies [[`484100e`](https://github.com/softistx/nxgt-janus/commit/484100eb5b6fd10fc3b7f3278caf9bdf6bf2072b)]:
  - @softistx/janus@0.72.0
  - @softistx/janus-graphql@0.29.5

## 0.23.1

### Patch Changes

- Updated dependencies [[`ff9d162`](https://github.com/softistx/nxgt-janus/commit/ff9d162c77b0be6c6703a0ea6d3c156f54692782)]:
  - @softistx/janus@0.71.0
  - @softistx/janus-graphql@0.29.4

## 0.23.0

### Minor Changes

- [#899](https://github.com/softistx/nxgt-janus/pull/899) [`05b7e8e`](https://github.com/softistx/nxgt-janus/commit/05b7e8e9ff28081dca90689d8a157cceaba51290) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `oauthResolvers({ approveOptions })`: a hook, called once per approval after `beforeApprove` in both `approveOAuthRequest` and `approveOAuthDeviceRequest` with the same `(approval, ctx)` (it may be async), that answers `{ amr, acr, authTime }`. They are passed to `approve` / `approveDevice`, so the code, the tokens and the ID token carry them; `undefined` keeps today's behaviour. `OAuthApprovalRequest` gains the optional `acrValues`, `maxAge`, `prompt` and `loginHint` (authorization-code flow), and `OAuthApproveOptions` is exported from `@softistx/janus-oauth/graphql`.

- [#896](https://github.com/softistx/nxgt-janus/pull/896) [`0c1beb2`](https://github.com/softistx/nxgt-janus/commit/0c1beb26fd4470d5e8623215b71cab95fa646577) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The pending authorization request keeps `acr_values`, `max_age`, `prompt` and `login_hint`, from `/authorize` and from `/par` (kept through the redemption), validated: `max_age` is a non-negative integer, `prompt` a list of `none`, `login`, `consent`, `select_account` (`none` alone), and a bad value is `invalid_request`. `AuthorizationView` gains `acrValues` (`[]`), `maxAge` (`null`), `prompt` (`[]`) and `loginHint` (`null`), and the GraphQL `OAuthRequest` the matching fields. The package keeps and exposes them and enforces none: the application decides what proof to demand. The request record gains four optional members (a third-party store passes the new conformance case `requests.authenticationHintsRoundTrip`), and the Mongo `oauthRequests` collections persist them (run `syncMongoOAuth`). `createOidcProvider({ acrValuesSupported })` publishes `acr_values_supported` in discovery.

- [#901](https://github.com/softistx/nxgt-janus/pull/901) [`36f1d19`](https://github.com/softistx/nxgt-janus/commit/36f1d1984a20854c011bab1e497b8615bb8ac3ef) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `createOAuthServer({ events })` takes a listener, sync or async, or a list of them, called after each write with `{ id, type, occurredAt, issuer, clientId?, userId?, data }`. Eight types: `oauth.grant.created`, `oauth.grant.revoked`, `oauth.request.denied`, `oauth.refresh.reused`, `oauth.client.loginFailed`, `oauth.device.decided`, `oauth.token.exchanged` and `oauth.client.registered`. Events hold ids and codes, never a token, a secret, a signing key or an IP address; each names its issuer. A listener that throws fails nothing: it is an `OAUTH_EVENT_FAILED` process warning. Exports `OAuthEvent`, `OAuthEventType`, `OAuthEventListener` and `OAuthEvents`. Additive: no option, no store method and no event is required. [#895](https://github.com/softistx/nxgt-janus/issues/895)

- [#898](https://github.com/softistx/nxgt-janus/pull/898) [`ad06585`](https://github.com/softistx/nxgt-janus/commit/ad065854fcc729167fa7c4cf93df17ca6d41d17e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `instrumentOAuth(server, options?)` in `@softistx/janus-telemetry`: one span per OAuth endpoint (`oauth.authorize`, `oauth.token`, `oauth.par`, `oauth.introspect`, `oauth.revoke`, `oauth.device`, `oauth.register`, `oauth.deny`, `oauth.denyDevice`) with `oauth.client.id`, `oauth.grant_type`, `oauth.resource`, `oauth.dpop`, `oauth.par` and `oauth.error`, `oauth.client.refused` and `oauth.dpop.refused` warnings, and an `attributes` option for the application's own. A refusal leaves the span `ok`. Never a token, code, secret, e-mail or address. `createOAuthIssuers` in `@softistx/janus-oauth` gains an `instrument(server, resolved)` option that wraps each issuer's server once, when built. [#894](https://github.com/softistx/nxgt-janus/issues/894)

### Patch Changes

- Updated dependencies [[`fc6a247`](https://github.com/softistx/nxgt-janus/commit/fc6a24794c31ad9037ce8996d1eb6e17d7e52218)]:
  - @softistx/janus@0.70.0
  - @softistx/janus-graphql@0.29.3

## 0.22.0

### Minor Changes

- [#887](https://github.com/softistx/nxgt-janus/pull/887) [`c357324`](https://github.com/softistx/nxgt-janus/commit/c357324a5d77e3c5504eb8e4f533b27c4be6f641) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `oauthResolvers({ beforeApprove(approval, ctx) })` runs once before `approveOAuthRequest` and `approveOAuthDeviceRequest`, with the flow, the viewer, the pending request (client, resource, scopes, authorization details, expiry) and the viewer's selection. Throw to refuse: a GraphQL error reaches the client unchanged, an `OAuthError` of code `invalid_authorization_details` or `invalid_scope` answers `BAD_USER_INPUT`, and the request stays pending so it can still be denied. In the device flow the user code is looked up once after `beforeUserCodeLookup`, so the throttle counts the call once. New types `OAuthApproval` and `OAuthApprovalRequest`.

## 0.21.0

### Minor Changes

- [#884](https://github.com/softistx/nxgt-janus/pull/884) [`ed8f01a`](https://github.com/softistx/nxgt-janus/commit/ed8f01a45de2d6a1463c1362fa693495211917f3) Thanks [@SteveGT96](https://github.com/SteveGT96)! - RFC 9396 on the redirect consent and on connected applications. `approveOAuthRequest` takes `authorizationDetails: String`, a JSON array string of the elements the viewer allows (a subset of `oauthRequest.authorizationDetails`, as `approveOAuthDeviceRequest` does): omitted allows all, `"[]"` none, and a detail the request did not ask for is `BAD_USER_INPUT`. The grant keeps exactly the approved details. `OAuthGrantView` and `OAuthClientGrantView` gain `authorizationDetails` (`[]` for none), and the GraphQL `OAuthConnectedApp` gains `authorizationDetails` (a JSON array string, `null` for none), so a connected applications screen can show what was granted. `invalid_authorization_details` from a GraphQL `approve` now answers `BAD_USER_INPUT`, as `invalid_scope` does.

## 0.20.2

### Patch Changes

- Updated dependencies [[`66fcbe0`](https://github.com/softistx/nxgt-janus/commit/66fcbe0600adb3dbb3715a0a17ec89fa657f7936), [`9dbdfd5`](https://github.com/softistx/nxgt-janus/commit/9dbdfd588b80ec5c2d6172284cc6551ec617dfb0)]:
  - @softistx/janus@0.69.0
  - @softistx/janus-graphql@0.29.2

## 0.20.1

### Patch Changes

- Republish with the built `dist/`. The previous versions (janus 0.68.1, janus-oauth 0.20.0, janus-oauth-mongo 0.17.0, janus-oidc 0.3.29) were published without their build and cannot be resolved; skip them and take this version instead. No code change.
- Updated dependencies [`8c6118c`]:
  - @softistx/janus@0.68.2

## 0.20.0

### Minor Changes

- [#873](https://github.com/softistx/nxgt-janus/pull/873) [`2c3837d`](https://github.com/softistx/nxgt-janus/commit/2c3837d35885371e0d32cb65ed5bb27ddcc85c37) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Rich authorization requests (RFC 9396): a client asks for "pay this amount to this account" with `authorization_details` instead of a scope, the user allows all of it or a part of it, and the token, the resource and introspection carry exactly what was allowed.
  
  - **Declare and opt in.** A resource lists the types it accepts with a Standard Schema (`resources[url].authorizationDetails: { payment: { schema } }`), and a client lists the types it may use (`authorizationDetailsTypes`, never implied). The metadata gains `authorization_details_types_supported`. A resource may offer `scopes: []` when it declares a type.
  - **Ask.** `/authorize`, `/par` and `/device_authorization` read the parameter with fixed limits (4 KiB in a URL, 8 KiB elsewhere, 16 details, 8 levels). A refusal is the new error code `invalid_authorization_details`, and a request needs at least one scope or one detail. Prefer `/par`.
  - **Consent.** `AuthorizationView.authorizationDetails` and `deviceRequest()` show the validated details: render every one. `approve` and `approveDevice` take `authorizationDetails` to allow a subset (never more, never a changed detail). A re-consent replaces the grant's details and revokes its tokens when it leaves one out; a request that asked for none keeps the standing grant's details.
  - **Tokens.** The code and refresh grants take a subset parameter and can only narrow. The `/token` answer, a JWT access token claim and introspection report the details, and `principal.authorizationDetails` and `caller.authorizationDetails` expose them. A token is live while the grant allows a scope or a detail.
  - **Token exchange.** The new token inherits the subject's details on the same resource, `tokenExchange.policy` may narrow them (`authorizationDetails` in its answer), and a re-target drops them. The request may not send the parameter.
  - **GraphQL.** `OAuthRequest` and `OAuthDeviceRequest` gain `authorizationDetails: String` (a JSON array, `null` when none), and `approveOAuthDeviceRequest` takes an optional selection. `approveOAuthRequest` allows all of them.
  - **Stores.** The store port keeps the details (optional `authorizationDetails` on requests, codes, grants, tokens, device authorizations and approved device decisions, and `authorizationDetailsTypes` on clients). The memory store keeps them, `canonicalAuthorizationDetails()` is exported, and a store that drops them is a `TypeError` naming its class, never a silently wider grant.
  
  Migration, from 0.19.x. These are breaking for types only; nothing changes for a server that declares no detail type:
  
  - `OAuthErrorCode` gains `invalid_authorization_details`: an exhaustive `switch` over it stops compiling until it handles the case.
  - `RESERVED_ACCESS_TOKEN_CLAIMS` gains `authorization_details`: an `accessTokens.claims` hook that returns it now throws a `TypeError`.
  - `AuthorizationView`, `OAuthDeviceRequestView`, `OAuthPrincipal`, `BearerCaller`, `OAuthTokenResponseContext`, `AccessTokenClaimsContext`, `OAuthTokenExchangeSubject` and `OAuthTokenExchangeContext` gain a required `authorizationDetails` (`[]` for none): add it to a hand-built double or test fixture.
  - `OAuthServer` gains a required `authorizationDetailsTypes` (`[]` for none): a hand-built server double must add it.
  - `OAuthTokenResponse` and the introspection answer gain an optional `authorization_details`; `OAuthTokenExchangePolicy`'s answer gains an optional `authorizationDetails`.
  - The store records and `OAuthDeviceDecision` gain optional fields, and the conformance suite gains seven cases: a third-party store must keep the details and pass them, or the server throws a `TypeError` when a request carrying details is read back. `upsertGrant` now replaces a grant's details and removes them when the new grant has none (see `docs/guide/store.md#authorization-details`).
  - A `scopes: []` resource is now accepted when it declares a type, and a token holding details alone is live: a resource check that assumed "no scope means no access" must look at `principal.authorizationDetails` too.
  - A schema that rewrites a detail's `locations` to anything but the request's resource is now refused (`invalid_authorization_details`), and a schema that answers a value that is not JSON (a `Date`, a `Map`, a class instance, a bigint) is a `TypeError` naming its type. Only plain objects pass: an object from another realm (a `vm` context) or with a custom prototype is refused the same way.
  - `approveDevice` reads the decision's details back like the request's: a store whose `decideDeviceAuthorization` drops them is a `TypeError` naming the store's class.

### Patch Changes

- Updated dependencies [[`89a28ca`](https://github.com/softistx/nxgt-janus/commit/89a28cab949b801e1861fcd574190099705d1b2f)]:
  - @softistx/janus@0.68.1

## 0.19.2

### Patch Changes

- Updated dependencies [[`d521348`](https://github.com/softistx/nxgt-janus/commit/d521348143c93d2dea80dc115adfb640baf5278a)]:
  - @softistx/janus@0.68.0
  - @softistx/janus-graphql@0.29.1

## 0.19.1

### Patch Changes

- Updated dependencies [[`3cd8a84`](https://github.com/softistx/nxgt-janus/commit/3cd8a8462932b8a4015886bcb54c9289b74bc62e)]:
  - @softistx/janus@0.67.0
  - @softistx/janus-graphql@0.29.0

## 0.19.0

### Minor Changes

- [#853](https://github.com/softistx/nxgt-janus/pull/853) [`b777555`](https://github.com/softistx/nxgt-janus/commit/b777555629fb5b6199f0d2b619c7395221669c84) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Export `deleteClient(store, clientId, { now })`, the revoking client delete without a server: it deletes the client record, then revokes the client's grants and every token it holds (exchanged tokens included), and answers whether a record was deleted. It throws a `TypeError` before deleting anything on a store without `revokeClientGrants`. `now` (a `Date`, default the current time) stamps the revocations. `OAuthServer.deleteClient` now calls it, with no change in behaviour.

## 0.18.0

### Minor Changes

- [#850](https://github.com/softistx/nxgt-janus/pull/850) [`7888a07`](https://github.com/softistx/nxgt-janus/commit/7888a07c396916dda558c6261847b829ddce0a4d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `OAuthServer.deleteClient(clientId)`: it deletes the client record, then revokes the client's grants and every token it holds (exchanged tokens under another client's grant included), so a token exchange in flight revokes what it stored. It answers whether a record was deleted, and throws a `TypeError` before deleting anything on a store without `revokeClientGrants`. `store.deleteClient` stays a raw record delete that closes no token.

## 0.17.1

### Patch Changes

- Updated dependencies [[`32d6288`](https://github.com/softistx/nxgt-janus/commit/32d6288c7538d9716d630f66fb84e63ce8dea046)]:
  - @softistx/janus@0.66.0
  - @softistx/janus-graphql@0.28.5

## 0.17.0

### Minor Changes

- [#843](https://github.com/softistx/nxgt-janus/pull/843) [`26c7e2c`](https://github.com/softistx/nxgt-janus/commit/26c7e2c2d5347be07ab097c7906a33c7aa792c9c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The token exchange grant (RFC 8693). `createOAuthServer({ tokenExchange: { policy } })` lets a confidential client that lists `TOKEN_EXCHANGE_GRANT` in its `grantTypes` trade a user's access token (`subject_token`, optionally with an `actor_token` of its own) for a narrower one. Your `policy(context)` answers `{ mode: 'delegation' | 'impersonation', scopes? }` or `null` (`access_denied`) and can only narrow. The new token is for the same user, holds at most the subject token's live scopes and the target resource's, never outlives the subject token, has no refresh token, lives under the subject's grant (revoking the grant, or the exchanging client, closes it) and cannot be exchanged again (an impersonation result included; only a token a client exchanged from its own grant, no different from the one it came from, can be). `delegation` adds `act` to the JWT, to introspection and to `OAuthPrincipal.actor` and `BearerCaller.actor`; the answer carries `issued_token_type`. One DPoP proof per request: a bound subject token and a bound actor token must share its key. Dynamic registration and client metadata documents refuse the URN, and the metadata lists the grant only when `tokenExchange` is set. The memory store's `revokeClientGrants` also closes the tokens a client holds under another client's grant, and a third-party store passes the new conformance cases `tokens.actor` and `grants.revokeClientForeign`. See `docs/guide/token-exchange.md`.
  
  **Type changes that can break a build:**
  
  - `OAuthClientGrantType` gains `'urn:ietf:params:oauth:grant-type:token-exchange'`, and so does the `grantType` of the `tokenResponse` hook context: an exhaustive `switch` over either stops compiling.
  - `RESERVED_ACCESS_TOKEN_CLAIMS` gains `act` and `may_act`: an `accessTokens.claims` hook that returns either now throws a `TypeError`.
  - `OAuthServer` gains a required `tokenExchange: boolean` (true when the grant is served and listed in the metadata): a test double or wrapper that builds an `OAuthServer` by hand must add it.
  - `OAuthTokenResponse` gains an optional `issued_token_type`, and the introspection answer an optional `act`.
  - `OAuthPrincipal` and `BearerCaller` gain an optional `actor`, and `OAuthAccessTokenRecord` an optional `actor` (`OAuthTokenActor`, new): a store that rebuilds a record field by field must carry it.

## 0.16.1

### Patch Changes

- [#834](https://github.com/softistx/nxgt-janus/pull/834) [`278494a`](https://github.com/softistx/nxgt-janus/commit/278494ae10a1d72ec215e37977fcc33498e560b9) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A DPoP proof refused at a resource now says which check failed: `authenticateRequest`'s `invalid_dpop_proof` refusal carries a `description` (`htm does not match`, `the proof was already used`, …, the token endpoint's own text), and `bearerCaller` puts it in the challenge as `error_description`. It never echoes the proof.

## 0.16.0

### Minor Changes

- [#830](https://github.com/softistx/nxgt-janus/pull/830) [`8a76b63`](https://github.com/softistx/nxgt-janus/commit/8a76b63efe6c5b97409ae1cb8cf7d7fd4d7c9e8b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - No refresh token for a client that cannot use it. A client whose explicit `grantTypes` leaves out `refresh_token` (`['authorization_code']`, or `[DEVICE_GRANT]` alone) gets an access token alone from the code and device grants: the token response has no `refresh_token` key (never `null`), no refresh row is stored, and the `tokenResponse` hook sees `tokens.refreshToken: null`. A client with no list (the default) and a request with no known client still receive one. The refresh grant is unchanged: it still refuses such a client with `unauthorized_client`. A public client under DPoP without the refresh grant gets a bound access token and no refresh token. The store port does not change; a third-party store passes the new conformance case `grants.accessOnly`.
  
  **Type changes that can break a build:**
  
  - `OAuthTokenResponse.refresh_token` becomes optional (`refresh_token?: string`): code that reads it as a `string` must handle `undefined`.
  - The `tokenResponse` hook context's `tokens.refreshToken` becomes `string | null`.
  
  **Run-time change:** a client with an explicit `grantTypes` that lacks `refresh_token`, including `[DEVICE_GRANT]` alone, no longer receives a refresh token at sign-in. To keep it, add `'refresh_token'` to the list (in MongoDB: `updateMany({ grantTypes: { $exists: true, $nin: ['refresh_token'] } }, { $addToSet: { grantTypes: 'refresh_token' } })` on `oauthClients` and `oauthPartitionedClients`). Refresh tokens already issued to such clients are not revoked: they expire, and the refresh grant already refused them. Guide: `docs/guide/refresh-and-grants.md`.

### Patch Changes

- Updated dependencies [[`8df5702`](https://github.com/softistx/nxgt-janus/commit/8df570286ff6b872b447cd623da576f9e423c409)]:
  - @softistx/janus@0.65.0
  - @softistx/janus-graphql@0.28.4

## 0.15.0

### Minor Changes

- [#817](https://github.com/softistx/nxgt-janus/pull/817) [`93f6040`](https://github.com/softistx/nxgt-janus/commit/93f604025bf80409875e7c5b55101e054bc4d4ca) Thanks [@SteveGT96](https://github.com/SteveGT96)! - DPoP, sender-constrained tokens (RFC 9449). `createOAuthServer({ dpop: { algorithms?, proofLifetime?, required?, nonce?, replay? } })` binds an access token (and a public client's refresh token) to the key of a per-request `DPoP` proof: the token endpoint answers `token_type: 'DPoP'` (a JWT access token carries `cnf: { jkt }`), `dpop_jkt` binds a code at `/authorize` and `/par`, a `DPoP` header at `/par` binds the pushed request, and `dpop_signing_alg_values_supported` joins the RFC 8414 metadata. Nothing changes for a server that does not set `dpop`: it ignores the header and the parameter.
  
  - **Replay cache or nonce.** `dpop` needs `replay` (the new `DPoPReplayCache` port, `createMemoryDPoPReplayCache()` for one instance, the Mongo cache of `@softistx/janus-oauth-mongo` for several) unless `nonce: { secret }` is set; neither is a wiring `TypeError`. Nonces are stateless (an HMAC over the issuer and a 5-minute window, the previous window accepted) and answer `use_dpop_nonce` with a `DPoP-Nonce` header, on errors only. Without a cache, a captured proof can be replayed while it is fresh and its nonce valid.
  - **Requiring it.** `dpop: { required: true }` for every client, or per client with `dpopBoundAccessTokens` (`createClient`, the record, registration's `dpop_bound_access_tokens`). A client that requires DPoP on a server without `dpop` is a `TypeError`.
  - **Refresh.** A public client's refresh token is bound to the key of the code exchange and each rotation needs a proof of that key (`invalid_grant` with none, `invalid_dpop_proof` for another key); a confidential client's is not bound, and each new access token is bound to the key of that call's proof. An unbound refresh token stays unbound, whatever proof comes with it: a departure from the MUST of RFC 9449 §5, so that a holder of a pre-DPoP token cannot choose its key.
  - **Resource side.** `oauth.authenticateRequest(request, { resource })` answers `{ ok: principal }` or `{ refused: { scheme, error, nonce? } }` (`authenticate` is unchanged in shape and answers `null` for any refusal); it accepts `Authorization: DPoP` with the proof checked against the token (`ath`), method, URL, nonce and replay, refuses a bound token sent as `Bearer`, and takes `{ headers, method, url }` for a proxy's public URL. `protectedResource({ dpop: { algorithms, required? } })` adds the `DPoP algs="…"` challenge and the RFC 9728 metadata; `bearerCaller` and introspection (`token_type: 'DPoP'`, `cnf`) take it.
  - **Departures.** An `ath` in a token-endpoint proof is refused (stricter than the RFC); a `PS256` proof needs a key of 2048 bits or more, which the JOSE library enforces.
  - **New exports:** `OAuthDPoPOptions`, `DPoPReplayCache`, `createMemoryDPoPReplayCache`, `replayKey`, `createDPoPNonces`, `DPoPNonces`, `verifyDPoPProof`, `DPoPProofCheck`, `DPoPProof`, `jwkThumbprint`, `DPoPAlgorithm`, `DPoPRequest`, `OAuthAuthentication`, `OAuthAuthenticateInput`, `OAuthRefusal`, `UseDPoPNonceError`, the error codes `invalid_dpop_proof` and `use_dpop_nonce`, and, from `/conformance`, `describeDPoPReplayCaches` with its cases and `referenceDPoPReplayHarness`. The trailing `DPoPRequest` argument of `exchange`, `exchangeCode`, `exchangeRefreshToken`, `exchangeDeviceCode` and `pushAuthorizationRequest` is optional.
  
  **Type changes that can break a build:**
  
  - `token_type` widens from `'Bearer'` to `'Bearer' | 'DPoP'` on the token response and the introspection answer: an exhaustive `switch` over it stops compiling.
  - `cnf` joins the reserved claims (`RESERVED_ACCESS_TOKEN_CLAIMS`): an `accessTokens.claims` hook that returns it is refused with a `TypeError`.
  - `OAuthPrincipal` gains a required `jkt: string | null` (`null` for a plain bearer token): code that builds a principal by hand, or a mock of `authenticate`, must add it.
  - `OAuthServer` gains `authenticateRequest` and `dpop`: a hand-written `OAuthServer` stand-in must add them.
  - `bearerCaller`'s `oauth` is now `Pick<OAuthServer, 'authenticateRequest'>` (it was `Pick<OAuthServer, 'authenticate'>`), and its `resource` `Pick<ProtectedResource, …>` gains `dpop`; a stub `ProtectedResource` or `oauth` passed to it needs the new members.
  - The optional record fields `jkt` (access and refresh tokens), `dpopJkt` (requests and codes) and `dpopBoundAccessTokens` (clients) join the store records. A third-party store must keep them, absent when not given, and pass the five new conformance cases (`tokens.jktRoundTrip`, `tokens.rotateJkt`, `codes.dpopJktRoundTrip`, `requests.dpopJktRoundTrip`, `clients.dpopBoundAccessTokensRoundTrip`); the server throws a `TypeError` naming a store that drops `jkt` from a bound token. Guide: `docs/guide/dpop.md`.

## 0.14.0

### Minor Changes

- [#806](https://github.com/softistx/nxgt-janus/pull/806) [`b0c6518`](https://github.com/softistx/nxgt-janus/commit/b0c6518a71b065e6ce1d02a4cb3be9dd48f54617) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Pushed authorization requests (RFC 9126). `createOAuthServer({ pushedAuthorizationRequests: {} })` turns on the `POST /par` endpoint (`endpoints.pushedAuthorizationRequest`, the same name as the option for its path) and `oauth.pushAuthorizationRequest(params, credentials?)`, which authenticates the client (a Basic header, or `client_id` in the body for a public client), runs the `/authorize` checks, keeps the request and answers `{ request_uri, expires_in }` (`201`, `no-store`). The client then sends the user to `/authorize?client_id=…&request_uri=…`; the request is used once and every other parameter is ignored. The metadata gains `pushed_authorization_request_endpoint` (and `require_pushed_authorization_requests` when required), which `@softistx/janus-oidc`'s discovery merges as it is.
  
  - Options: `pushedAuthorizationRequests: { required? }` (types `OAuthPushedRequestOptions`, `OAuthPushedAuthorization`) and `lifetimes.pushedRequest` (`'60s'`, a wiring `TypeError` when longer than `lifetimes.request`).
  - Requiring it: for every client with `required: true`, or per client with `requirePushedAuthorizationRequests` on the record and `createClient`, registered as `require_pushed_authorization_requests`. `/authorize` without a `request_uri` is then `invalid_request` (redirected); a client that requires it on a server with the option off is refused with "this client requires pushed authorization requests, which this server does not offer". A client metadata document cannot set the flag.
  - New error code `invalid_request_uri` (`OAuthErrorCode`), shown and never redirected.
  - Store: no new method. A pushed request is an `OAuthAuthorizationRequestRecord` under the id `par:` + 64 hex characters, written with `insertAuthorizationRequest` and taken with `consumeAuthorizationRequest`, and the client record carries the optional `requirePushedAuthorizationRequests`. The conformance suite gains `requests.opaqueId` and `clients.requirePushedAuthorizationRequestsRoundTrip`: **a third-party store must pass both new cases** (keep a `par:` id as an opaque string, consume it once, and read the client flag back as written, `true`, `false` and absent apart).
  - Run-time note: an `/authorize` call that carries a `request_uri` now fails with `invalid_request_uri` (it used to be ignored), including on a server with the option off.
  
  Nothing changes for a server that does not set the option, besides that note. Guide: `docs/guide/par.md`.

## 0.13.0

### Minor Changes

- [#800](https://github.com/softistx/nxgt-janus/pull/800) [`dc81ae8`](https://github.com/softistx/nxgt-janus/commit/dc81ae8f0ececdc8e1382d81072a1607de5099b2) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A client's `grantTypes` is now enforced on the authorization code and refresh grants, as it already was on the device grant. `/authorize` and the `authorization_code` grant answer `unauthorized_client` ("this client is not registered for the authorization code grant") for a client whose list leaves out `authorization_code`; the `refresh_token` grant answers it ("… the refresh token grant") for a client whose list leaves out `refresh_token`. Both refuse before anything is spent: the code is not consumed and the refresh token is not rotated. A client with no list still takes `authorization_code` and `refresh_token`; the device grant is still never implied. `createClient` (`TypeError`) and dynamic registration (`invalid_client_metadata`) now refuse a list with neither `authorization_code` nor the device URN (`[]`, `['refresh_token']`), which could use no grant. The store conformance suite gains `clients.grantTypesRoundTrip`.
  
  **Breaking:** an explicit `grantTypes` list is taken as written, so a stored client whose list lacks `refresh_token` can no longer refresh: `['authorization_code']`, and every device client registered with `[DEVICE_GRANT]` alone (a refresh token is still minted for it, but cannot be redeemed). A client whose list lacks `authorization_code` can no longer start the code flow.
  
  - Stored clients whose list is `[]` or `['refresh_token']` (accepted before by `createClient`, and by dynamic registration with `redirect_uris`) now lose every grant.
  - `createClient` (`TypeError`) and dynamic registration (`invalid_client_metadata`) refuse those lists from now on.
  
  **Run-time change:** a refresh by such a client answers `unauthorized_client` (HTTP 400) where it answered a new token pair; `/authorize` redirects to the client's redirect URI with `error=unauthorized_client`. Clients with no list, or a list that names the grant, are unchanged.
  
  **Migrating:** add `refresh_token` to the explicit lists of the stored clients (the snippet only touches clients that have an explicit list; a client with no list is unchanged).
  
  ```ts
  const client = await store.findClient(id);
  if (client?.grantTypes !== undefined && !client.grantTypes.includes('refresh_token'))
  	await store.upsertClient({ ...client, grantTypes: [...client.grantTypes, 'refresh_token'] });
  ```
  
  It only touches clients with an explicit list. A stored `[]` or `['refresh_token']` has no usable grant: set `['authorization_code', 'refresh_token']` on it instead, or clear `grantTypes`.
  
  For `@softistx/janus-oauth-mongo`, once, on both collections, in this order:
  
  ```js
  // 1. Stored lists that could use no grant ([] or ['refresh_token']): give them the default grants
  //    (or $unset grantTypes to return to the default).
  for (const name of ['oauthClients', 'oauthPartitionedClients'])
  	db[name].updateMany(
  		{ grantTypes: { $exists: true, $nin: ['authorization_code', 'urn:ietf:params:oauth:grant-type:device_code'] } },
  		{ $addToSet: { grantTypes: { $each: ['authorization_code', 'refresh_token'] } } },
  	);
  // 2. Explicit lists that lack refresh_token: add it.
  for (const name of ['oauthClients', 'oauthPartitionedClients'])
  	db[name].updateMany(
  		{ grantTypes: { $exists: true, $ne: [], $nin: ['refresh_token'] } },
  		{ $addToSet: { grantTypes: 'refresh_token' } },
  	);
  ```
  
  New device clients list `[DEVICE_GRANT, 'refresh_token']` when the device refreshes.

## 0.12.1

### Patch Changes

- [#797](https://github.com/softistx/nxgt-janus/pull/797) [`963545d`](https://github.com/softistx/nxgt-janus/commit/963545d40cc69d236a8145b19f0a2dd0a06b6da5) Thanks [@SteveGT96](https://github.com/SteveGT96)! - An empty consent no longer revokes the user's standing grant. `approve` and `approveDevice` refuse an empty `scopes` with `invalid_scope` ("allow at least one scope, or deny the request") before anything is decided, so the request stays pending and the grant keeps its tokens; `approveOAuthRequest` and `approveOAuthDeviceRequest` answer `BAD_USER_INPUT` for `scopes: []`. A request that asks for no scope is refused too (`invalid_scope`), and a resource declared with `scopes: []` is a wiring `TypeError`.
  
  **Run-time change:** `/authorize` and `/device_authorization` without `scope` (absent, empty or blank) now answer `invalid_scope`; an empty request could never yield a token, but it was accepted and stored. A client that sends no `scope` must send the scopes the resource offers (publish them as `scopes_supported`). To refuse a consent, call `deny` / `denyDevice`, never `approve` with `[]`.

- [#796](https://github.com/softistx/nxgt-janus/pull/796) [`c90db69`](https://github.com/softistx/nxgt-janus/commit/c90db695e861ece9c412ee68fe9a026b48d58896) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Roadmap: the device authorization grant is shipped (0.12.0 and 0.13.0); the two follow-ups are listed under Next.

## 0.12.0

### Minor Changes

- [#783](https://github.com/softistx/nxgt-janus/pull/783) [`5616e11`](https://github.com/softistx/nxgt-janus/commit/5616e11de3155c7af98da904794e2ccf9d06573a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Adds the OAuth 2.0 device authorization grant (RFC 8628) ([#500](https://github.com/softistx/nxgt-janus/issues/500)): a device with no browser asks for a code, the user approves it on another device, and the device polls the token endpoint.
  
  - **Turn it on**: `createOAuthServer({ deviceAuthorization: { verificationUri } })` (unset, the grant answers `unsupported_grant_type`; a store without the capability is a wiring `TypeError`), with `lifetimes.deviceCode` (default `'10m'`) and `lifetimes.devicePollInterval` (default `'5s'`, must be above zero, else a `TypeError`). The server gains `authorizeDevice`, `deviceRequest`, `approveDevice`, `denyDevice` and `exchangeDeviceCode`, and `exchange` dispatches `grant_type=urn:ietf:params:oauth:grant-type:device_code` to it. A client opts in by listing the URN in `grantTypes`, else `unauthorized_client`. The URN is exported as `DEVICE_GRANT`.
  - **Dynamic registration**: `registerClient` refuses the device URN with `invalid_client_metadata` unless `deviceAuthorization.dynamicClients` is `true` (new `OAuthDeviceOptions` type), because a device client is a public client anyone could register under any name. Only a device client the option allows may register with no `redirect_uris`, and `createClient` with `grantTypes` that omit `authorization_code` may pass an empty `redirectUris`; a grant list with nothing usable (`['refresh_token']`, `[]`) and no redirect URIs is `invalid_client_metadata`.
  - **The store port**: four optional methods on `OAuthStore` (`insertDeviceAuthorization`, `findDeviceAuthorization`, `decideDeviceAuthorization`, `pollDeviceAuthorization(hash, now, expect)`), all or none: `assertOAuthStore` refuses a store with only some. `expect` is the polling client's id and the `resource` it named (or `null`), checked inside the atomic poll. The memory store implements them, and `@softistx/janus-oauth-mongo` ships the Mongo one. The port types are split: `OAuthGrantMethods` holds the grant methods.
  - **Revoking spends held approvals**: `revokeGrant`, `revokeUserGrants`, `revokeClientGrants` and `revokeGrantsByResource` spend every approved, unconsumed device authorization of what they revoke as `denied`, so a held code polls `access_denied` and revokes nothing. A third-party store with the device capability must do the same, and honour the `spare` option of `revokeGrant` (the one approval a narrowing consent keeps), also spending as `denied`. `spare` is an optional parameter, so a store that ignores it still compiles: the conformance case `device.revokeSpare` catches it at run time. A `dryRun` of `revokeGrantsByResource` spends nothing.
  - **HTTP**: `createOAuthEndpoints` serves `POST /device_authorization` (path key `endpoints.deviceAuthorization`, default `<issuer>/device_authorization`) only when `deviceAuthorization` is set. It authenticates the client as the token endpoint does, takes `scope` and `resource`, and answers `device_code`, `user_code`, `verification_uri`, `verification_uri_complete`, `expires_in` and `interval` as `no-store` JSON. The token endpoint's device polling answers the RFC 8628 §3.5 errors, and its `invalid_grant` description now says "of this device authorization". The metadata document gains `device_authorization_endpoint` and lists the URN in `grant_types_supported`, only when the option is set.
  - **GraphQL**: `oauthTypeDefs` gains `oauthDeviceRequest(userCode)`, `approveOAuthDeviceRequest(userCode, scopes, bound)` (a fresh session, `STEP_UP_REQUIRED` otherwise; `scopes` may only narrow) and `denyOAuthDeviceRequest(userCode)`, plus the type `OAuthDeviceRequest`. An unknown, lapsed or decided code, and a server without `deviceAuthorization`, all answer `NOT_FOUND`. `oauthResolvers` gains the optional `beforeUserCodeLookup(ctx)` hook, run before every user-code lookup: throw a GraphQL error from it to rate-limit guesses.
  - **Conformance** (`@softistx/janus-oauth/conformance`): a `device` group that a store without the capability skips with a reason, covering polls, decisions and the four revokes. `OAuthStoreCase.needs` may be a list (`OAuthStoreNeed`, now exported): a custom runner reads it with `[needs ?? []].flat()`, not `needs === 'faults'`.
  
  **What stops compiling or changes at run time**
  
  - `OAuthServer` and `OAuthGraphQLServer` gain required methods (`authorizeDevice`, `deviceRequest`, `approveDevice`, `denyDevice`, `exchangeDeviceCode`, and the boolean `deviceAuthorization`): a hand-written implementation or test double must add them.
  - `OAuthOptionalStoreMethod` gains four methods, and `OAuthStoreCase.group` and `needs` widen: a `Record<…>` over them in a harness must add entries.
  - `OAuthClientGrantType` gains `'urn:ietf:params:oauth:grant-type:device_code'`, `OAuthErrorCode` gains `authorization_pending`, `slow_down`, `expired_token` and `unauthorized_client`, and `OAuthTokenResponseContext.grantType` gains the URN: code that switches exhaustively over them must handle the new members.
  - A custom conformance runner that tests `needs === 'faults'` must normalise a list first.

### Patch Changes

- [#779](https://github.com/softistx/nxgt-janus/pull/779) [`97acd77`](https://github.com/softistx/nxgt-janus/commit/97acd77293a600aee438bc57cc819b265180ea60) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Declarations are now emitted by TypeScript 7.
- Updated dependencies [[`97acd77`](https://github.com/softistx/nxgt-janus/commit/97acd77293a600aee438bc57cc819b265180ea60)]:
  - @softistx/janus-graphql@0.28.3

## 0.11.5

### Patch Changes

- Updated dependencies [[`a7722d0`](https://github.com/softistx/nxgt-janus/commit/a7722d0c785e9f3f8cff4fa6d3549ad3d893f1b8)]:
  - @softistx/janus@0.64.0
  - @softistx/janus-graphql@0.28.1

## 0.11.4

### Patch Changes

- Updated dependencies [[`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c), [`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c)]:
  - @softistx/janus-graphql@0.28.0
  - @softistx/janus@0.63.0

## 0.11.3

### Patch Changes

- Updated dependencies [[`65505b7`](https://github.com/softistx/nxgt-janus/commit/65505b7a1d060365bb970d0114893c2989f71539)]:
  - @softistx/janus@0.62.0
  - @softistx/janus-graphql@0.27.3

## 0.11.2

### Patch Changes

- [#759](https://github.com/softistx/nxgt-janus/pull/759) [`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Install from npm.softistx.com; published to npm.softistx.com and GitHub Packages.
- Updated dependencies [[`048e792`](https://github.com/softistx/nxgt-janus/commit/048e7929218fd99c9c0bc86f271ac7faa5a18693), [`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659)]:
  - @softistx/janus-graphql@0.27.2
  - @softistx/janus@0.61.1

## 0.11.1

### Patch Changes

- Updated dependencies [[`bf857ba`](https://github.com/softistx/nxgt-janus/commit/bf857ba7e89d42553d095c16f3c46743e3dd597f)]:
  - @softistx/janus@0.61.0
  - @softistx/janus-graphql@0.27.1

## 0.11.0

### Minor Changes

- [#741](https://github.com/softistx/nxgt-janus/pull/741) [`13b7ed1`](https://github.com/softistx/nxgt-janus/commit/13b7ed1d11d8809942dfe7c41bbebf24b76b7e9c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Bound grants and a bearer resolver for MCP endpoints.
  
  - `approve(who, id, { scopes, bound })` binds a grant to one object (`OAuthBound`, `{ type, id }`); approving again with another object, or none, revokes the tokens the grant opened. `OAuthPrincipal` answers `bound` and `clientName`; `grants.list(user, { bound })`, `grants.revokeAllBound()` and `grants.listBound()`; `OAuthGrantView.bound`. The store keeps it through the new optional `listBoundGrants` capability, with three conformance cases.
  - `bearerCaller({ accounts, oauth, resource })` resolves an `Authorization: Bearer` API key or OAuth access token to `{ kind, id, name, userId, scopes, bound }`, or to the 401 (with its `WWW-Authenticate` challenge) or 503 to answer. `ProtectedResource.scopes`.
  - `mcpClientDefaults`, `MCP_CLIENT_REDIRECT_URIS` and `MCP_METADATA_DOCUMENT_HOSTS`: the MCP clients' redirect URIs, metadata-document hosts and lifetimes, to spread into `createOAuthServer()`.
  - GraphQL: `OAuthBound`, `OAuthBoundInput`, `OAuthConnectedApp.bound`, `connectedApps(bound:)` and `approveOAuthRequest(bound:)`, turned on by `oauthResolvers({ bound: { allowed, required } })`.
  - `@softistx/janus-oauth-mongo` stores a grant's `bound`, implements `listBoundGrants`, and adds the partial `bound` index on `oauthGrants`: rerun `syncMongoOAuth()` (or `syncMongoOAuthPartitioned()`) before deploying: the earlier collection validator refuses a grant with a `bound` (`Document failed validation`, code 121), and the sync replaces it and creates the index. `bearerCaller` reads the API key `scopes` and `bound` of the matching `@softistx/janus` release, so upgrade both together.
  
  The new members of `OAuthPrincipal`, `OAuthGrantView`, `OAuthGrants` and `ProtectedResource` are required: a hand-written test double of one of them needs them too.

### Patch Changes

- Updated dependencies [[`7b318e2`](https://github.com/softistx/nxgt-janus/commit/7b318e2aa685e147cf2b03fc23b7a5e9ea0077f7), [`c5c5180`](https://github.com/softistx/nxgt-janus/commit/c5c5180110e3b04e0e99c4f58cace27a1ae70629), [`6b0e8d1`](https://github.com/softistx/nxgt-janus/commit/6b0e8d1437134794e053b6297f68e344f8c85e62)]:
  - @softistx/janus@0.60.0
  - @softistx/janus-graphql@0.27.0

## 0.10.2

### Patch Changes

- Updated dependencies [[`6526e13`](https://github.com/softistx/nxgt-janus/commit/6526e135ca4983c0e4eeffba8b3ad61a49bd86f2), [`75c2914`](https://github.com/softistx/nxgt-janus/commit/75c2914b4385713063ccbe46d2281428277205b2), [`0f3f0e5`](https://github.com/softistx/nxgt-janus/commit/0f3f0e5816dc7dfce8d148f0dfaeced5f32b8160)]:
  - @softistx/janus@0.59.0
  - @softistx/janus-graphql@0.26.1

## 0.10.1

### Patch Changes

- Updated dependencies [[`bf5af76`](https://github.com/softistx/nxgt-janus/commit/bf5af76d60d07312117fb136e88b19413840eae8)]:
  - @softistx/janus-graphql@0.26.0

## 0.10.0

### Minor Changes

- [#708](https://github.com/softistx/nxgt-janus/pull/708) [`e1f3f59`](https://github.com/softistx/nxgt-janus/commit/e1f3f5946d984934d9ccab367aa78c0bef2fefeb) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `accessTokens: { format: 'jwt', keys, claims }`: a hook that adds claims (a `roles` array, say) to every JWT access token at signing time, as `ClaimsFor` does for an ID token. It gets `{ subject, clientId, scopes, audience }`, may be async, and runs on every issue and refresh. A claim named `iss`, `sub`, `aud`, `exp`, `iat`, `nbf`, `jti`, `client_id` or `scope` (`RESERVED_ACCESS_TOKEN_CLAIMS`) is refused with a `TypeError` and no token is stored. Introspection does not return the extra claims. Exports `AccessTokenClaimsHook`, `AccessTokenClaimsContext` and `RESERVED_ACCESS_TOKEN_CLAIMS`. [#705](https://github.com/softistx/nxgt-janus/issues/705)

- [#707](https://github.com/softistx/nxgt-janus/pull/707) [`3c3e486`](https://github.com/softistx/nxgt-janus/commit/3c3e4860973d4941acadd096f4eb60f4544811a2) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The OAuth store lists clients and a client's grants, and revokes by client, for an admin console ([#706](https://github.com/softistx/nxgt-janus/issues/706)). New optional `OAuthStore` methods `listClients({ cursor, limit })`, `listClientGrants(clientId, { cursor, limit })` (both answer `{ items, nextCursor }`) and `revokeClientGrants(clientId, at)`, implemented by the memory and MongoDB stores and tried by the conformance suite; an `OAuthClientRecord` carries an optional `grantTypes`, which dynamic registration and `createClient` record; and `oauth.grants` gains `listClients`, `listForClient` and `revokeForClient`. Existing stores keep working. The MongoDB store adds a `clientId` index on grants, access tokens and refresh tokens: run `syncMongoOAuth(db)`.

## 0.9.3

### Patch Changes

- Updated dependencies [[`3cc1970`](https://github.com/softistx/nxgt-janus/commit/3cc1970c3c02644557b4c905e324d644aa0df61c)]:
  - @softistx/janus@0.58.0
  - @softistx/janus-graphql@0.25.3

## 0.9.2

### Patch Changes

- Updated dependencies [[`8422bd9`](https://github.com/softistx/nxgt-janus/commit/8422bd907dc35632bce7486dff8a204ba9296f05), [`c9fb89d`](https://github.com/softistx/nxgt-janus/commit/c9fb89d84a185790f674acc676558d6d1aa2150a)]:
  - @softistx/janus@0.57.0
  - @softistx/janus-graphql@0.25.2

## 0.9.1

### Patch Changes

- Updated dependencies [[`75c2628`](https://github.com/softistx/nxgt-janus/commit/75c2628a9a00706f857c2b49ab8f22d9bbd24bcf)]:
  - @softistx/janus@0.56.0
  - @softistx/janus-graphql@0.25.1

## 0.9.0

### Minor Changes

- [#687](https://github.com/softistx/nxgt-janus/pull/687) [`ec46d94`](https://github.com/softistx/nxgt-janus/commit/ec46d94e7ed28c7fb12c2dcdcb882d7efc5352b5) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A key store with no `current` signing key now makes the token endpoint answer `503 { "error": "temporarily_unavailable" }` instead of a 500. The failure is a new exported `NoSigningKeyError`, an `OAuthError` of code `temporarily_unavailable` (RFC 6749 §4.1.2.1) with `status` 503, so a multi-tenant host can test `error instanceof NoSigningKeyError` without wrapping the key store. The message is unchanged and the code is not spent. `OAuthErrorCode` gains `'temporarily_unavailable'` and `OAuthError.status` is now `400 | 401 | 503`. Fixes [#683](https://github.com/softistx/nxgt-janus/issues/683).

### Patch Changes

- Updated dependencies [[`b51f34b`](https://github.com/softistx/nxgt-janus/commit/b51f34b893492da08700e941bd51334fff27cd45)]:
  - @softistx/janus-graphql@0.25.0

## 0.8.4

### Patch Changes

- Updated dependencies [[`6d88c18`](https://github.com/softistx/nxgt-janus/commit/6d88c18990daf2763cd7bfa48a39c8f7ba25f063)]:
  - @softistx/janus@0.55.0
  - @softistx/janus-graphql@0.24.1

## 0.8.3

### Patch Changes

- Updated dependencies [[`7b49b40`](https://github.com/softistx/nxgt-janus/commit/7b49b40ac0342ea994def18796c5caad837e03c6), [`d0f2604`](https://github.com/softistx/nxgt-janus/commit/d0f2604bb71e947bc0612d65a8ed78217c35b74a), [`ef5450e`](https://github.com/softistx/nxgt-janus/commit/ef5450eb52ffa159540379cdfb152ab3e775f57a)]:
  - @softistx/janus-graphql@0.24.0
  - @softistx/janus@0.54.0

## 0.8.2

### Patch Changes

- Updated dependencies [[`2e43c66`](https://github.com/softistx/nxgt-janus/commit/2e43c66891cbfe6564183c794ec205168e78281b), [`7332dcf`](https://github.com/softistx/nxgt-janus/commit/7332dcf89946f18a7ba6b8cdbfd6cb18d650b28b)]:
  - @softistx/janus@0.53.0
  - @softistx/janus-graphql@0.23.1

## 0.8.1

### Patch Changes

- Updated dependencies [[`69c71e7`](https://github.com/softistx/nxgt-janus/commit/69c71e78936ce30a99cd5a940957046107366d3b), [`855ea05`](https://github.com/softistx/nxgt-janus/commit/855ea05e434c2361b21b986c88ab779e6375832d)]:
  - @softistx/janus-graphql@0.23.0
  - @softistx/janus@0.52.0

## 0.8.0

### Minor Changes

- [#646](https://github.com/softistx/nxgt-janus/pull/646) [`da9d12e`](https://github.com/softistx/nxgt-janus/commit/da9d12e1703f2c3db5a2d6b1f3723875772acc13) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `findCurrentKey(now)` to the `SigningKeyStore` port: the `current` key alone, private JWK decrypted, `null` when none. JWT access tokens are signed with it, so a token costs one decryption instead of one per published key. The memory store implements it and the conformance suite checks it. **Breaking for third-party `SigningKeyStore` adapters: add `findCurrentKey`** (`assertSigningKeyStore` names it when missing). Adapters that implement `SigningKeyStore` fail `assertSigningKeyStore` until they add `findCurrentKey(now): Promise<SigningKeyRecord | null>`. Refs [#631](https://github.com/softistx/nxgt-janus/issues/631).

## 0.7.0

### Minor Changes

- [#635](https://github.com/softistx/nxgt-janus/pull/635) [`af6adba`](https://github.com/softistx/nxgt-janus/commit/af6adba2e591e234e72b344a0e40965c705c1328) Thanks [@SteveGT96](https://github.com/SteveGT96)! - OpenID Connect hooks and client authentication. Optional record fields `nonce` (request, code, tokens) and `authTime`, `amr`, `acr` (code, tokens), carried from `/authorize` and `approve(who, id, { authTime?, amr?, acr? })` (`amr` is checked: an array of strings) through a refresh; the store port gains these optional fields only, and `describeOAuthStores()` checks their round trip. A `tokenResponse(context)` option adds fields to the token answer, given the server's `issuer` among its data (it cannot set `access_token`, `token_type`, `expires_in`, `refresh_token` or `scope`; it runs before the tokens are stored). A `defaultResource` option stands in for a missing `resource`. `client_secret_basic` (RFC 6749 §2.3.1): `OAuthClientRecord` gains `tokenEndpointAuthMethod` and `secretHash`; `oauth.createClient()` and dynamic registration answer the plain secret once; the token, revocation and introspection endpoints read the Basic header (`exchange`, `revoke` take `credentials`; `authenticateClient()` and `basicCredentials()` are exported); a public client that sends a secret is `invalid_client`. The metadata announces `client_secret_basic`.
  
  **Breaking (0.x minor):** `/introspect` now answers only an authenticated confidential client, and `introspection.authorize(request, client)` receives it as a second argument. To migrate: create a confidential client per resource server with `oauth.createClient()`, send its secret in the Basic header, and read the caller from the `client` argument of `introspection.authorize` instead of the Authorization header.
  
  `DEFAULT_SIGNING_ALG` (`'ES256'`) is exported: the algorithm `rotateSigningKeys` generates by default.
  
  Refs [#556](https://github.com/softistx/nxgt-janus/issues/556).

## 0.6.0

### Minor Changes

- [#633](https://github.com/softistx/nxgt-janus/pull/633) [`38b9b41`](https://github.com/softistx/nxgt-janus/commit/38b9b4152c7db81aec646a84fd8e7fbebea61ff3) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Several issuers in one process: `createOAuthIssuers({ resolve, build, endpoints?, cache? })` keeps one built `OAuthServer` per issuer in an in-process LRU cache (`cache.max`, default 100; `cache.idle`, default `'1h'`), chosen per request. `resolve(request)` answers `{ issuer, version }` or `null` (404) and is cheap; `build(resolved)` runs only on a miss or when `version` changes, once for concurrent misses; failures reject and are not cached. It answers `serverFor(request)` and `evict(issuer)`, and `handle(request)` when `endpoints` (the `createOAuthEndpoints` options, or a function of the resolved issuer) is given; a store object serving two issuers is refused. `oauthResolvers({ oauth })` takes a function of the GraphQL context as well as a server, to pick the issuer's server per request. Refs [#555](https://github.com/softistx/nxgt-janus/issues/555).

## 0.5.0

### Minor Changes

- [#569](https://github.com/softistx/nxgt-janus/pull/569) [`0f7d6c7`](https://github.com/softistx/nxgt-janus/commit/0f7d6c7b7b4a4d835f2ea9d7021934496c4c2cb3) Thanks [@SteveGT96](https://github.com/SteveGT96)! - JWT access tokens (RFC 9068): `accessTokens: { format: 'jwt', keys }` on `createOAuthServer` signs access tokens with the current key of a `SigningKeyStore` (`typ: at+jwt`, `kid`, claims `iss`, `sub`, `aud`, `client_id`, `scope`, `jti`, `exp`, `iat`); opaque stays the default. The record keeps the hash of the JWT, so `OAuthStore` is unchanged, and `authenticate` verifies the signature (the key published at that instant) and still checks the store, so revocation holds. `createOAuthEndpoints` adds `jwks` (with JWT tokens) and `introspect` (RFC 7662, off unless `introspection: { authorize }` is given), and the metadata adds `jwks_uri` and `introspection_endpoint`. `OAuthServer` gains `introspect(params)` and `jwks`. Refs [#553](https://github.com/softistx/nxgt-janus/issues/553).
  
  `introspection.authorize` may answer `{ resources }` to admit a caller for the tokens of those resources only (RFC 7662 §4); `oauth.introspect(params, { resources? })` is the same without HTTP.

- [#559](https://github.com/softistx/nxgt-janus/pull/559) [`b5bf158`](https://github.com/softistx/nxgt-janus/commit/b5bf1587a94155f8eb8f46a57a2b09187c30d999) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Signing keys for JWT access tokens: the `SigningKeyStore` port (`findKeys(now)`, `findPublicKeys(now)` (the same keys without the private JWK, nothing decrypted: what verification and the JWKS read), `insertKey`, atomic `promote`, `retire`; keys are `current`, `next` or `retired`, an absence is `null` / `[]` / `false`, a failure throws `StoreFailure`), `createMemorySigningKeys()`, `assertSigningKeyStore()`, `rotateSigningKeys(store, { now, lead, retireAfter, every?, alg? })` (a pure step for a scheduled job; ES256 by default, `'EdDSA'` opt-in; keys generated with `jose`, now a dependency) `publicMembers(jwk)` (the public members of a JWK, for adapters) and `publicJwks(store, now)` (current, next and not-yet-expired retired keys, public members only). The conformance subpath adds `describeSigningKeyStores()` and `referenceSigningKeyStoreHarness()`. Refs [#552](https://github.com/softistx/nxgt-janus/issues/552).

## 0.4.14

### Patch Changes

- Updated dependencies [[`1bc6492`](https://github.com/softistx/nxgt-janus/commit/1bc6492179176ffe131d6b39ea8d4163070ae402)]:
  - @softistx/janus-graphql@0.22.0

## 0.4.13

### Patch Changes

- Updated dependencies [[`43e80ce`](https://github.com/softistx/nxgt-janus/commit/43e80cedb75be2b57ff2b0e22393bf762eeb09eb)]:
  - @softistx/janus@0.51.0
  - @softistx/janus-graphql@0.21.1

## 0.4.12

### Patch Changes

- Updated dependencies [[`13c2a27`](https://github.com/softistx/nxgt-janus/commit/13c2a277dbcbe5cad01897c6cb353f313f89ede8), [`8373347`](https://github.com/softistx/nxgt-janus/commit/837334790e493ffae000ed5a2e920e2ac95bd605), [`5b5a6f5`](https://github.com/softistx/nxgt-janus/commit/5b5a6f54e256c582d30cd07b31f8c52a1bd340bd)]:
  - @softistx/janus-graphql@0.21.0

## 0.4.11

### Patch Changes

- Updated dependencies [[`4d06e5e`](https://github.com/softistx/nxgt-janus/commit/4d06e5e12ec15bc59d7e99b4020593f88dd27ffc)]:
  - @softistx/janus@0.50.0
  - @softistx/janus-graphql@0.20.1

## 0.4.10

### Patch Changes

- Updated dependencies [[`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268), [`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268)]:
  - @softistx/janus-graphql@0.20.0
  - @softistx/janus@0.49.0

## 0.4.9

### Patch Changes

- Updated dependencies [[`55f2f3f`](https://github.com/softistx/nxgt-janus/commit/55f2f3f2a589cf11b25d6af7275e8cee231ea481), [`23698d9`](https://github.com/softistx/nxgt-janus/commit/23698d9a6131423a3e9e1b64556dfebc37a91f8d), [`a3e98c3`](https://github.com/softistx/nxgt-janus/commit/a3e98c30aa7aa29900a93169806fd3fc5cde0e34), [`9570691`](https://github.com/softistx/nxgt-janus/commit/9570691233cf68b3fb986ae52692b7473f5a4ad7)]:
  - @softistx/janus@0.48.0
  - @softistx/janus-graphql@0.19.0

## 0.4.8

### Patch Changes

- Updated dependencies [[`cd45ba9`](https://github.com/softistx/nxgt-janus/commit/cd45ba9459cc28ac207703da7c38f9d710b363c7)]:
  - @softistx/janus-graphql@0.18.0

## 0.4.7

### Patch Changes

- Updated dependencies [[`37df454`](https://github.com/softistx/nxgt-janus/commit/37df454839b3ffb2c35a26e32189720ade4be775), [`2bf2fcb`](https://github.com/softistx/nxgt-janus/commit/2bf2fcbd557caab29ccc716b0efc295e7901a915), [`8e176af`](https://github.com/softistx/nxgt-janus/commit/8e176af2be6e5899efeaff59ba049c81187af9d8), [`6b2b94c`](https://github.com/softistx/nxgt-janus/commit/6b2b94cc4192b875aac437233d5bba05c2eb066e)]:
  - @softistx/janus@0.47.0
  - @softistx/janus-graphql@0.17.0

## 0.4.6

### Patch Changes

- Updated dependencies [[`fd9bd79`](https://github.com/softistx/nxgt-janus/commit/fd9bd79b0ae1e640d5141bc57e46d57faaea995d)]:
  - @softistx/janus@0.46.0
  - @softistx/janus-graphql@0.16.1

## 0.4.5

### Patch Changes

- Updated dependencies [[`0751032`](https://github.com/softistx/nxgt-janus/commit/0751032b5649e954be574faa3433966aad4e2869)]:
  - @softistx/janus-graphql@0.16.0

## 0.4.4

### Patch Changes

- Updated dependencies [[`61fea02`](https://github.com/softistx/nxgt-janus/commit/61fea02ea3be04ac9c163ff5d11a27b1f95fb629), [`97b157d`](https://github.com/softistx/nxgt-janus/commit/97b157d6f6971da03bfb65c4b80bc9668f7eec51)]:
  - @softistx/janus@0.45.0
  - @softistx/janus-graphql@0.15.1

## 0.4.3

### Patch Changes

- Updated dependencies [[`a5a4799`](https://github.com/softistx/nxgt-janus/commit/a5a4799091c2709533e62bde78b60fd2337434aa)]:
  - @softistx/janus-graphql@0.15.0

## 0.4.2

### Patch Changes

- Updated dependencies [[`4eccbc2`](https://github.com/softistx/nxgt-janus/commit/4eccbc212435e02aaeca59f2eacab99bb0e5c83a), [`fd7e81e`](https://github.com/softistx/nxgt-janus/commit/fd7e81e365752293e303f72db0501c0d56b3a9a6), [`c4a0c2d`](https://github.com/softistx/nxgt-janus/commit/c4a0c2dd3182a0e703ec8b191eb9f682b3b1f7af)]:
  - @softistx/janus-graphql@0.14.0
  - @softistx/janus@0.44.0

## 0.4.1

### Patch Changes

- Updated dependencies [[`029d3d4`](https://github.com/softistx/nxgt-janus/commit/029d3d4848a603f43afedc3321c25557dcdecd04), [`226ea08`](https://github.com/softistx/nxgt-janus/commit/226ea08337a823386492a6f7d9f3fab209d6176d), [`a6ab575`](https://github.com/softistx/nxgt-janus/commit/a6ab5752b373b1f2b300b0142f5161ceaa1fadd6)]:
  - @softistx/janus@0.43.0
  - @softistx/janus-graphql@0.13.1

## 0.4.0

### Minor Changes

- [#468](https://github.com/softistx/nxgt-janus/pull/468) [`cded6ac`](https://github.com/softistx/nxgt-janus/commit/cded6ace0fb0c85a71c78aef6b232a428e468197) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Breaking for a custom OAuthStore**: it must implement `revokeGrantsByResource` (`assertOAuthStore` checks it).
  
  Add `OAuthStore.revokeGrantsByResource(selector, at, { dryRun })`: revokes every standing grant, access token and refresh token whose resource equals (or differs from) a given one, answers the counts, counts without writing under `dryRun`, and changes nothing the second time. The selector is `{ equals }` or `{ differs }`, exactly one key and a string: anything else is a `TypeError`, not a `StoreFailure`. New types `OAuthResourceSelector` and `OAuthResourceRevocation`. Implemented in the memory and MongoDB stores and covered by the conformance suite. Fixes [#467](https://github.com/softistx/nxgt-janus/issues/467).

## 0.3.7

### Patch Changes

- Updated dependencies [[`519f5a7`](https://github.com/softistx/nxgt-janus/commit/519f5a74d99604830a7b7b5a8c5f596f50ee3946), [`4ca0d0c`](https://github.com/softistx/nxgt-janus/commit/4ca0d0cd691b773c7b8256d73aaafc3d5930fc79), [`79654ce`](https://github.com/softistx/nxgt-janus/commit/79654ce888d6ce6974d078055c69b476550d1753), [`a1d3caf`](https://github.com/softistx/nxgt-janus/commit/a1d3caf90f182772792e0a0450739beaf68db5d0), [`f61b81a`](https://github.com/softistx/nxgt-janus/commit/f61b81aa10d32c0a5667b75757249338a2a68183)]:
  - @softistx/janus@0.42.0
  - @softistx/janus-graphql@0.13.0

## 0.3.6

### Patch Changes

- Updated dependencies [[`2c7cd4b`](https://github.com/softistx/nxgt-janus/commit/2c7cd4bda7b6450788edfe63b40adc22992eeaf9), [`2c7cd4b`](https://github.com/softistx/nxgt-janus/commit/2c7cd4bda7b6450788edfe63b40adc22992eeaf9)]:
  - @softistx/janus@0.41.0
  - @softistx/janus-graphql@0.12.1

## 0.3.5

### Patch Changes

- Updated dependencies [[`5e29d93`](https://github.com/softistx/nxgt-janus/commit/5e29d93be8433960e515ae533d2e612ddfcda19f)]:
  - @softistx/janus-graphql@0.12.0

## 0.3.4

### Patch Changes

- Updated dependencies [[`4ad42ff`](https://github.com/softistx/nxgt-janus/commit/4ad42ffdc21b84b0a27254eef8d3e07ce0ef3233), [`a43bd41`](https://github.com/softistx/nxgt-janus/commit/a43bd41a3aa89906aba46b01ae46fa0a80f4052b)]:
  - @softistx/janus@0.40.0
  - @softistx/janus-graphql@0.11.2

## 0.3.3

### Patch Changes

- [#394](https://github.com/softistx/nxgt-janus/pull/394) [`f28f648`](https://github.com/softistx/nxgt-janus/commit/f28f64853b63e936e1c33e9b515fd9bcad793dab) Thanks [@SteveGT96](https://github.com/SteveGT96)! - GitHub Packages drops `peerDependenciesMeta`, so Bun installs the optional peers as required; document the `bun install --omit=peer` workaround. Fixes [#389](https://github.com/softistx/nxgt-janus/issues/389).
- Updated dependencies [[`f28f648`](https://github.com/softistx/nxgt-janus/commit/f28f64853b63e936e1c33e9b515fd9bcad793dab), [`a123440`](https://github.com/softistx/nxgt-janus/commit/a123440b05f742b3ac56dbc20c07a8f62cef8a1f)]:
  - @softistx/janus-graphql@0.11.1
  - @softistx/janus@0.39.0

## 0.3.2

### Patch Changes

- [#384](https://github.com/softistx/nxgt-janus/pull/384) [`bc217b5`](https://github.com/softistx/nxgt-janus/commit/bc217b58b10f10df63a2a757ae2ceddbb2f4d1fd) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs and types tests name the `@softistx/*` packages (mongo, redis, drizzle, telemetry, mail and its transports) in place of the `@nxgt/*` ones they moved from. No code change.
- Updated dependencies [[`90b007e`](https://github.com/softistx/nxgt-janus/commit/90b007eb34d3703ec0caf1312857bb72cabd5e2f), [`bc217b5`](https://github.com/softistx/nxgt-janus/commit/bc217b58b10f10df63a2a757ae2ceddbb2f4d1fd)]:
  - @softistx/janus-graphql@0.11.0
  - @softistx/janus@0.38.1

## 0.3.1

### Patch Changes

- Updated dependencies [[`8f0bb51`](https://github.com/softistx/nxgt-janus/commit/8f0bb51b1a04aebf0a462c994779001bd46df76d), [`e6431dc`](https://github.com/softistx/nxgt-janus/commit/e6431dc3ac7a161db229badedefb984047fb3944), [`e6431dc`](https://github.com/softistx/nxgt-janus/commit/e6431dc3ac7a161db229badedefb984047fb3944), [`30d0805`](https://github.com/softistx/nxgt-janus/commit/30d080504ba4248849ec5c1e0096625db7a04459)]:
  - @softistx/janus-graphql@0.10.0
  - @softistx/janus@0.38.0

## 0.3.0

### Minor Changes

- [#367](https://github.com/softistx/nxgt-janus/pull/367) [`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Renamed from its @nxgt/ name; published to GitHub Packages (private).

### Patch Changes

- Updated dependencies [[`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c)]:
  - @softistx/janus@0.37.0
  - @softistx/janus-graphql@0.9.0

## 0.2.2

### Patch Changes

- [#354](https://github.com/softistx/nxgt-janus/pull/354) [`4bfe04d`](https://github.com/softistx/nxgt-janus/commit/4bfe04dcb529619c3baa699a55516f6925b3f66c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Describe the rest of the shipped OAuth GraphQL SDL (`graphql/oauth.graphqls`, `graphql/oauth-admin.graphqls`, `oauthTypeDefs`, `oauthAdminTypeDefs`): `OAuthRequest.id/client/scopes`, `OAuthConnectedApp.client/resource/scopes`, `OAuthScope.name` and the arguments of `oauthRequest`, `approveOAuthRequest`, `denyOAuthRequest`, `revokeConnectedApp`, `adminConnectedApps` and `adminRevokeConnectedApp`. `sdl.spec.ts` now fails on any shipped element without a description.

## 0.2.1

### Patch Changes

- [#351](https://github.com/softistx/nxgt-janus/pull/351) [`1c89793`](https://github.com/softistx/nxgt-janus/commit/1c89793c0c1ed29ebe43c646e328dc8d6404e9db) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A refused scope on `approveOAuthRequest` now reaches the client as `BAD_USER_INPUT` (400) under Yoga's default error masking, instead of `INTERNAL_SERVER_ERROR` "Unexpected error.". Fixes [#350](https://github.com/softistx/nxgt-janus/issues/350).

## 0.2.0

### Minor Changes

- [#348](https://github.com/softistx/nxgt-janus/pull/348) [`5933354`](https://github.com/softistx/nxgt-janus/commit/59333544f98ba037043356f12b168e1f4b2abf18) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `oauthResolvers({ adminFreshWithin: '5m' })` makes `adminRevokeConnectedApp` require a session that proved who it is within that duration: an older one is `STEP_UP_REQUIRED`. Off by default; `admin` is still checked first. Fixes [#347](https://github.com/softistx/nxgt-janus/issues/347).

## 0.1.0

### Minor Changes

- [#333](https://github.com/softistx/nxgt-janus/pull/333) [`c7fb5ee`](https://github.com/softistx/nxgt-janus/commit/c7fb5eeaa0b2e98602f8f1b26071806f182741fd) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The first release: an OAuth 2.1 authorization server add-on for `@nxgt/janus`. `createOAuthServer()` runs the authorization-code flow with PKCE `S256` and `resource` (RFC 8707), rotating refresh tokens with reuse detection, revocation and the user's grants; client registration by metadata document URL or by dynamic registration restricted to known redirect URIs; `createOAuthEndpoints()` and `protectedResource()` for the fetch-style endpoints and an MCP server's RFC 9728 metadata and challenges; `@nxgt/janus-oauth/graphql` for the consent and connected-applications screens; the `OAuthStore` port with an in-memory reference and the `@nxgt/janus-oauth/conformance` suite. Tokens are opaque and stored as sha256 hashes; the consent screen is yours.
