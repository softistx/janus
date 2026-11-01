---
'@nxgt/janus': minor
---

Add API keys: `janus({ apiKeys: { store, prefix, lifetimes, maxActive?, freshWithin?, lastUsedEvery?, types?, revokeOnPasswordReset? } })` adds `auth.apiKeys` (absent from the type without the block) with `create(current, { name, lifetime })`, `list`, `revoke(id, { owner? })` and `revokeAll`. The token (`sl_<id>_<secret>`) is shown once and only its SHA-256 hash is stored; every key expires from the configured `lifetimes`; `create` needs a session fresh within `freshWithin` and refuses past `maxActive` standing keys. `resetPassword.confirm` now revokes the user's keys unless `revokeOnPasswordReset: false`; `delete` removes them and `collectExpired()` collects the lapsed ones. Wiring mistakes are a `TypeError` naming `apiKeys.…`. Also exports `ApiKey`, `CreatedApiKey`, `ApiKeysApi`, `ApiKeysConfig`, `Principal`, `KeyAuthenticated`, `ApiKeyLimitError` and `ApiKeyInvalidError`.

Breaking for an exhaustive switch over `JanusErrorCode`: two new codes, `API_KEY_LIMIT` (409, `maxActive`) and `API_KEY_INVALID` (400, `field`). Breaking for a hand-built `Authenticated<U>` (a test double): it gains `via: 'session'`, and `JanusError.reason` also admits `'apiKey'`. `apiKeys` is now a reserved user type name. Accepting a key on a request (`authenticate`) follows in a later release.
