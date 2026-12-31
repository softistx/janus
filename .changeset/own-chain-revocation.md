---
'@softistx/janus-oauth': minor
'@softistx/janus-oauth-mongo': minor
---

Revoking a refresh token (`/revoke`, RFC 7009) now ends the tokens of **that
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
