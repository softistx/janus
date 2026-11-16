---
'@softistx/janus-oauth-mongo': patch
'@softistx/janus-mongo': patch
---

fix: report a bad `Db`'s type, never its value. The wiring and purge errors of `createMongoOAuth`, `createMongoSigningKeys`, `purgeMongoOAuthPartition` and `purgeMongoStoresPartition` now say `(got <typeof db>)` and refuse any value without a `collection` function, so a connection string passed by mistake never reaches a log.
