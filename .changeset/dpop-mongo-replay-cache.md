---
"@softistx/janus-oauth-mongo": minor
---

DPoP (RFC 9449) for `@softistx/janus-oauth`. `createMongoDPoPReplayCache(db)` is the `DPoPReplayCache` of its `dpop` option, in a new TTL collection `oauthDpopReplay` (a unique `_id`, one atomic upsert per proof, a lapsed document counted as unused before the TTL monitor reaps it; `StoreFailure` on an outage), and it passes the replay-cache conformance suite. The store keeps the new optional fields in both layouts: `jkt` on access and refresh tokens, `dpopJkt` on requests and codes, `dpopBoundAccessTokens` on clients.

**Run `syncMongoOAuth(db)` (or `syncMongoOAuthPartitioned(db)`) before the first write of a new field.** Four validators change (`oauthClients.dpopBoundAccessTokens`, `dpopJkt` on `oauthRequests` and `oauthCodes`, `jkt` on both token collections), and the sync creates `oauthDpopReplay` (nine collections now, the replay cache included in the partitioned sync: its keys carry no partition); a write that carries a new field before it fails with `Document failed validation`. Requires `@softistx/janus-oauth` with `dpop`.
