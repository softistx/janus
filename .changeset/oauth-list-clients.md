---
'@softistx/janus-oauth': minor
'@softistx/janus-oauth-mongo': minor
---

The OAuth store lists clients and a client's grants, and revokes by client, for an admin console (#706). New optional `OAuthStore` methods `listClients({ cursor, limit })`, `listClientGrants(clientId, { cursor, limit })` (both answer `{ items, nextCursor }`) and `revokeClientGrants(clientId, at)`, implemented by the memory and MongoDB stores and tried by the conformance suite; an `OAuthClientRecord` carries an optional `grantTypes`, which dynamic registration and `createClient` record; and `oauth.grants` gains `listClients`, `listForClient` and `revokeForClient`. Existing stores keep working. The MongoDB store adds a `clientId` index on grants, access tokens and refresh tokens: run `syncMongoOAuth(db)`.
