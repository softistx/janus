---
"@softistx/janus-oauth-mongo": minor
---

Store RFC 9396 authorization details (needs `@softistx/janus-oauth` 0.20.0): a canonical JSON string on requests, codes, grants, tokens and device authorizations, and `authorizationDetailsTypes` on clients. The collection validators change: run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) before deploying the new server, or writes that carry the new fields answer `Document failed validation`. The sync sends `collMod`, which needs the `dbAdmin` role. No data migration: rows already stored are read back unchanged.
