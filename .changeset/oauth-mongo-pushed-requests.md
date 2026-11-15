---
"@softistx/janus-oauth-mongo": minor
---

The store carries the optional `requirePushedAuthorizationRequests` of a client (pushed authorization requests, `@softistx/janus-oauth`), in both layouts, with `true`, `false` and absent kept apart; it passes the two new conformance cases (`requests.opaqueId`, `clients.requirePushedAuthorizationRequestsRoundTrip`). A pushed request is stored like a pending one, so there is no new collection or index. **Run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` in the partitioned layout) on an existing database before deploying**: the `oauthClients` validator an earlier version wrote refuses extra fields, so saving a client with `requirePushedAuthorizationRequests` fails with `Document failed validation` (code 121) until the sync replaces it. Requires `@softistx/janus-oauth` with the option.
