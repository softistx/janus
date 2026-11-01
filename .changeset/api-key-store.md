---
'@nxgt/janus': minor
---

Add the `ApiKeyStore` port for API keys, a separate opt-in port (`JanusStores` is untouched, so no adapter breaks): `ApiKeyRecord`, `ApiKeyStore`, `assertApiKeyStore()`, the in-memory `createMemoryApiKeys()`, and the conformance suite adapters run, `describeApiKeyStores` with its cases and `referenceApiKeyHarness` from `@nxgt/janus/conformance`. `StoreFailure.slot` also accepts `apiKeys`.
