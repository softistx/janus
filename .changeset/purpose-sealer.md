---
"@softistx/janus": minor
---

`sealerFor(keys, purpose)` seals an application's own secrets at rest with the keys `janus()` and `parseSealingKeys` take. It returns `{ seal(id, plaintext), unseal(id, sealed), sealWith, needsReseal(sealed) }`: AES-256-GCM in the `v1.<key id>.<iv>.<ciphertext and tag>` form with the id as additional data, the first key seals and every key opens, so keys rotate by id. The key of each entry is derived for the purpose, so a value never opens under another purpose or under the second factor's keys. `unseal` answers `null` on any failure instead of throwing. An empty purpose or an invalid key list is a `TypeError`. New type `PurposeSealer`. Fixes #735.
