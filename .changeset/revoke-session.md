---
'@softistx/janus-oauth': minor
'@softistx/janus-oauth-mongo': minor
---

`oauth.revokeSession(sid)` ends everything one sign-in session obtained: its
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
