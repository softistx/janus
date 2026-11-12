---
'@softistx/janus-mongo': minor
---

Partitioned user stores: `createMongoStores(db, { partition })` and `createMongoInvitations(db, { partition })` keep several pools (one per issuer, say) in one database. Users, sessions, tokens, social links, passkeys and invitations live in `partitioned*` collections where every document carries its `partition` and every index leads with it, so the same e-mail is two users in two partitions and a credential id of one is not found from the other. Deploy with `syncMongoStoresPartitioned(db)` and `syncMongoInvitationsPartitioned(db)`. Without `partition` nothing changes: the default collections, keys and indexes are untouched.
