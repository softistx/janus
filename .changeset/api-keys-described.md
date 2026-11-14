---
'@softistx/janus-graphql': patch
---

`apiKeysTypeDefs` now describes every coordinate: the fields of `JanusApiKey` (`expiresAt`, `lastUsedAt` and `revokedAt` each have their own text), `JanusApiKeyBound`, `JanusApiKeyLifetimes`, `JanusApiKeyPage` and `JanusCreatedApiKey`, and the arguments of `createApiKey`, `revokeApiKey`, `apiKeys` and `boundApiKeys`, so an application whose schema check requires a description everywhere no longer fills them in. The `createApiKey` description says "Needs a recent step-up.". A spec holds that none is left undescribed.
