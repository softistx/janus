---
"@softistx/janus-oauth-mongo": minor
---

`createMongoOAuth(db, { partition })` keeps several issuers' stores in one database (opt-in): the same store over partitioned collections (`oauthPartitioned*`, created by `syncMongoOAuthPartitioned(db)`), where each document carries its `partition`, its `_id` is `JSON.stringify([partition, id])` like the signing keys', and every non-TTL index starts with `partition`, the grant's unique index included. Without `partition` nothing changes: the collections, the documents and the indexes are exactly what they were. `docs/guide/partitions.md` has the migration for a deployment that opts in. Refs #555.
