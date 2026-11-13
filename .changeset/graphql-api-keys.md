---
"@softistx/janus-graphql": minor
---

API keys over GraphQL. The opt-in SDL `apiKeysTypeDefs` (`graphql/janus-api-keys.graphqls`) and `apiKeysResolvers({ auth, lifetimes, authorize: { create, list, revoke }, bound? })`: `apiKeys` lists the caller's own keys, `boundApiKeys` every key bound to an object, `apiKeyLifetimes` the offered lifetimes; `createApiKey(name, lifetimeDays?, scopes?, boundTo?)` answers the secret once (`Cache-Control: no-store`) and `revokeApiKey(id, boundTo?)` revokes one. `JanusApiKey` answers `status` (`ACTIVE`, `REVOKED`, `EXPIRED`), `expiresAt` and `lastUsedAt`. Who may do what is the application's `authorize` hooks (`false` is `NOT_FOUND`); `bound(boundTo, ctx)` names the object a key is bound to. It needs `@softistx/janus` with bound API keys (`apiKeys.listBound`).
