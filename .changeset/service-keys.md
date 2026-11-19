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
- `@softistx/janus-mongo`, `@softistx/janus-drizzle`: store the new shape. Drizzle needs a migration: `user_id` and `expires_at` nullable, a `details jsonb` column.
- `@softistx/janus-oauth`: `bearerCaller({ …, serviceKeys: true })` answers a service key as `kind: 'service-key'` with `userId: null`, `scopes`, `bound`, `lastUsedAt` and `details`.
- `@softistx/janus-graphql`: `useJanus({ apiKey: 'service' })` accepts service keys; `principal()` may answer `via: 'serviceKey'`.
- `@softistx/janus-telemetry`: knows the `API_KEY_REFUSED` code.
