---
'@softistx/janus': minor
'@softistx/janus-mongo': minor
'@softistx/janus-drizzle': minor
'@softistx/janus-oauth': minor
'@softistx/janus-graphql': minor
'@softistx/janus-telemetry': patch
---

Service keys: API keys that belong to an object, outlive their creator and may never expire.

- `@softistx/janus`: `apiKeys.createService(current, { name, owner, scopes, lifetime, details? })`, `listOwned(owner)` and `revokeOwned(owner, id)`, on instances configured with `apiKeys.service: { authorize, maxActive? }`. `'never'` is a `lifetimes` entry that only `createService` takes. A service key has no user (`ApiKeyRecord.userId` and `expiresAt` are nullable, `details` is new) and authenticates to `authenticate(request, { apiKey: true, service: true })` as `via: 'serviceKey'` (`ServiceKeyAuthenticated`); without the option it stays anonymous. New error `API_KEY_REFUSED` (403) when `authorize` says no. The exported conformance specs gain service-key cases; a custom `ApiKeyStore` must keep a null `userId`, a null `expiresAt` and `details`.
- **Type-level break**: `ApiKey.userId` is now `Id | null` and `expiresAt` is `Date | null` on what `get` and `listBound` answer (a service key has neither), so a consumer that reads them needs a null check. `list`, `create` and `expiring` keep answering `UserApiKey`, with both set.
- `@softistx/janus-mongo`, `@softistx/janus-drizzle`: store the new shape. **Apply before deploying**: Mongo runs `syncMongoApiKeys(db)` (the old validator refuses a service key; `createService` fails with `STORE_FAILED`); Drizzle applies a migration (`user_id` and `expires_at` nullable, a `details jsonb` column), without which every API-key read and insert fails with `STORE_FAILED`.
- `@softistx/janus-oauth`: `bearerCaller({ …, serviceKeys: true })` answers a service key as `kind: 'service-key'` with `userId: null`, `scopes`, `bound`, `lastUsedAt` and `details`.
- `@softistx/janus-graphql`: `useJanus({ apiKey: 'service' })` accepts service keys; `principal()` may answer `via: 'serviceKey'`, and the user guards answer it `FORBIDDEN` (403, `extensions.reason: "serviceKey"`). `boundApiKeys` and `revokeApiKey` treat a service key as not found.
- `@softistx/janus-telemetry`: knows the `API_KEY_REFUSED` code.
