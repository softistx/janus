---
"@softistx/janus-drizzle": minor
"@softistx/janus-kit": patch
---

`createDrizzleApiKeys(db, { tables })`, the `ApiKeyStore` of the opt-in API key port over PostgreSQL, with the `bound` and `expiryNotice` capabilities and `deleteExpiredApiKeys`, and `defineJanusTables()` answers a ninth, opt-in `apiKeys` table (`api_keys`; `drizzle-kit generate` writes its migration once the schema file exports it). Every conditional write is one statement: `touchApiKey` carries the staleness test in its `where`, `revokeApiKey` keeps the first `revoked_at` with `coalesce`, `markApiKeyExpiryNotified` writes only `where expiry_notified_at is null`. `@softistx/janus-kit` never requires the `api_keys` table, even when the application's tables define it: the kit wires no API key store yet.
