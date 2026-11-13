---
"@softistx/janus-kit": minor
---

`apiKeys: true` opts in to API keys, on `/drizzle` and `/mongo` alike. With it, `connectKit` checks the `api_keys` table (PostgreSQL; `postgres.tables` must define `apiKeys`, else `defineConfig` throws a `TypeError`) or the `apiKeys` collection and its indexes (MongoDB, `syncMongoApiKeys`), and hands `auth` the store as `adapters.apiKeyStore`, for `janus({ ...adapters, apiKeys: { store: adapters.apiKeyStore, prefix, lifetimes } })`. Without it nothing API-key related is checked, created or required, and `adapters` has no `apiKeyStore`. `defineConfig`, `connectKit`, `KitConfig` and `SharedConfig` gain a third type parameter that follows the option; new type `KitApiKeyStore`.
