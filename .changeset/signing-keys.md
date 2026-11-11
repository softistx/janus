---
"@softistx/janus-oauth": minor
---

Signing keys for JWT access tokens: the `SigningKeyStore` port (`findKeys(now)`, `findPublicKeys(now)` (the same keys without the private JWK, nothing decrypted: what verification and the JWKS read), `insertKey`, atomic `promote`, `retire`; keys are `current`, `next` or `retired`, an absence is `null` / `[]` / `false`, a failure throws `StoreFailure`), `createMemorySigningKeys()`, `assertSigningKeyStore()`, `rotateSigningKeys(store, { now, lead, retireAfter, every?, alg? })` (a pure step for a scheduled job; ES256 by default, `'EdDSA'` opt-in; keys generated with `jose`, now a dependency) `publicMembers(jwk)` (the public members of a JWK, for adapters) and `publicJwks(store, now)` (current, next and not-yet-expired retired keys, public members only). The conformance subpath adds `describeSigningKeyStores()` and `referenceSigningKeyStoreHarness()`. No JWT is issued yet. Refs #552.
