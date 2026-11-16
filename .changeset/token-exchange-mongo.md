---
"@softistx/janus-oauth-mongo": minor
---

Persists the optional `actor` of a delegated access token (the token exchange grant of `@softistx/janus-oauth`) and accepts the token-exchange grant type in a client's `grantTypes`; `revokeClientGrants` also revokes the access tokens a client holds under another client's grant. The store passes the new conformance cases `tokens.actor` and `grants.revokeClientForeign`. Two validators change (`oauthClients` and the access-token collections): run `syncMongoOAuth(db)` before deploying. Peers `@softistx/janus-oauth` 0.17.
