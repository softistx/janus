---
'@softistx/janus-oauth': minor
'@softistx/janus-oauth-mongo': minor
'@softistx/janus-oidc': patch
---

The OAuth store has an optional `listGrantsBySid(sid, now)` capability: the grants (`{ grantId, clientId }`, in id order, once each) that hold a standing token issued under a session `sid`, so back-channel logout can fan out one logout token per client of a session instead of sending subject-only tokens and skipping the clients that require a `sid`. The memory store and `@softistx/janus-oauth-mongo` implement it (MongoDB: a partial `sid` index on both token collections, created by `syncMongoOAuth`; run it after upgrading); two conformance cases (`grants.listBySid`, `grants.listBySidStanding`) and an outage case cover it, and a store without it passes them untried. `OAuthSessionGrant` and `OAuthSessionGrants` are exported. The janus-oidc back-channel logout guide shows the recipe. Fixes #1124.
