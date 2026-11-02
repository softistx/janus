---
'@nxgt/janus-mongo': minor
---

Add the API key store for `@nxgt/janus`' opt-in `ApiKeyStore` port: `createMongoApiKeys(db)`, `syncMongoApiKeys(db)` and the `apiKeys` collection definition. `touchApiKey` is one conditional update, `revokeApiKey` keeps the first `revokedAt`, and a user's keys are listed in `_id` order from a `{ userId, _id }` index. A TTL index on `expiresAt` drops lapsed keys 30 days after they expire (storage hygiene, not the expiry); `deleteExpiredApiKeys` is not implemented. `syncMongoAdapter` and `createMongoAdapter` are unchanged: run `syncMongoApiKeys` as its own step, or `syncAll`, which now also creates `apiKeys`. Run the sync before deploying a version that configures `janus({ apiKeys })`.
