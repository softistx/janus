---
"@softistx/janus-oauth-mongo": minor
---

Store RFC 9396 authorization details as a canonical JSON string on requests, codes, grants, tokens and device authorizations, and `authorizationDetailsTypes` on clients. Seven validators change: run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) before deploying, or writes that carry the new fields answer `Document failed validation`. No data migration: rows already stored are read back unchanged.
