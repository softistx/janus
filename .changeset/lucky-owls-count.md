---
'@softistx/janus-oauth-mongo': minor
---

Implement `claimRefreshReuse`, so `lifetimes.refreshReuseGrace` of
`@softistx/janus-oauth` works over MongoDB: one conditional update counts the
tolerated uses of a spent refresh token, in a new optional field of the refresh
token document. No data migration.

Run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) before turning the
option on: the validator of an earlier sync refuses the field (code 121), and a
tolerated refresh then fails with a `StoreFailure`.
