---
'@softistx/janus-oauth': minor
'@softistx/janus-oauth-mongo': minor
---

Add `countClients({ source? })`: how many clients a store holds, all of them or those of one source, for a usage quota or a console's total without paging `listClients`. `@softistx/janus-oauth` adds the optional store method `countClients` (memory store, conformance and outage cases), `oauth.grants.countClients()`, the `OAuthClientCountOptions` type and the shared check `oauthClientCountSource()`. `@softistx/janus-oauth-mongo` implements it as one `countDocuments` inside the store's partition, on a new `source` index of the clients collections: run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) after upgrading to create it. Existing third-party stores keep working.
