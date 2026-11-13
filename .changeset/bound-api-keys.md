---
"@softistx/janus": minor
"@softistx/janus-mongo": minor
---

Scoped and bound API keys, and expiry notices. `apiKeys.create` takes optional `scopes` (1 to 32 OAuth scope tokens) and a `bound` object (`{ type, id }`), stored with the key and answered on the key principal (`principal.scopes`, `principal.bound`, `null` when unset) for the application to enforce. `apiKeys.listBound(object, page?)` and `apiKeys.revokeAllBound(user, object)` list and revoke the keys bound to one object; `apiKeys.expiring({ within })` and `apiKeys.markExpiryNotified(id)` let a sweep warn a user once before a key lapses. They rest on two optional `ApiKeyStore` capabilities, `bound` (`listBoundApiKeys`, `revokeBoundApiKeys`) and `expiryNotice` (`listExpiringApiKeys`, `markApiKeyExpiryNotified`), with their conformance cases, skipped for a store without them; using one on such a store is a `TypeError`. Keys created without scopes or bound are stored and answered as before. `createMongoApiKeys` has both capabilities and a new partial `bound` index: run `syncMongoApiKeys(db)` after upgrading.
