---
"@softistx/janus-oauth-mongo": minor
---

Rotate the signing-key master key without losing the stored keys. `createMongoSigningKeys` now accepts `encryptionKey` as a list: the first key seals every new record and any key of the list opens one (a list must be non-empty, hold 32-byte keys, and hold none twice; a single key behaves as before). The new `resealMongoSigningKeys(db, { encryptionKey, partition? })` re-encrypts the partition's stored keys under the first key and answers `{ resealed, current, skipped }`; it is idempotent and never overwrites a record changed meanwhile. To rotate, deploy `[oldKey, newKey]`, then `[newKey, oldKey]`, run `resealMongoSigningKeys` until it answers `resealed: 0` and `skipped: 0`, then deploy `newKey` alone. Fixes #654
