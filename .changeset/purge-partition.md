---
'@softistx/janus-oauth-mongo': minor
'@softistx/janus-mongo': minor
---

Add destructive, idempotent partition purges: `purgeMongoOAuthPartition(db, { partition, signingKeys? })` removes a partition's clients, requests, codes, grants, access tokens, refresh tokens and signing keys, and `purgeMongoStoresPartition(db, { partition })` / `purgeMongoInvitationsPartition(db, { partition, collection? })` its users, sessions, tokens, social links, passkeys and invitations. Each answers the count deleted per collection, refuses a missing or empty `partition`, and never touches the default layout or another partition.
