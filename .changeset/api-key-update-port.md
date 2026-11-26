---
'@softistx/janus': minor
---

An API key store may now implement the optional `update` capability, `updateApiKey(id, patch)`, to change a key in place: its name, scopes, details, expiry, and a new optional `replacedBy` on the record. It is a conditional write (only a standing, not yet replaced key), needs the `bound` capability, and `createMemoryApiKeys()` and the `describeApiKeyStores` conformance suite cover it. Stores that do not implement it keep working unchanged.
