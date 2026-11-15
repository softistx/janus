---
"@softistx/janus-oauth-mongo": minor
---

The store carries the optional `requirePushedAuthorizationRequests` of a client (pushed authorization requests, `@softistx/janus-oauth`), in both layouts, with `true`, `false` and absent kept apart; it passes the two new conformance cases (`requests.opaqueId`, `clients.requirePushedAuthorizationRequestsRoundTrip`). A pushed request is stored like a pending one, so there is no new collection, index or migration, and no `syncMongoOAuth` re-run is needed for it. Requires `@softistx/janus-oauth` with the option.
