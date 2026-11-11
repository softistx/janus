---
'@softistx/janus-oauth': minor
---

Add `findCurrentKey(now)` to the `SigningKeyStore` port: the `current` key alone, private JWK decrypted, `null` when none. JWT access tokens are signed with it, so a token costs one decryption instead of one per published key. The memory store implements it and the conformance suite checks it. **Breaking for third-party `SigningKeyStore` adapters: add `findCurrentKey`** (`assertSigningKeyStore` names it when missing). Adapters that implement `SigningKeyStore` fail `assertSigningKeyStore` until they add `findCurrentKey(now): Promise<SigningKeyRecord | null>`. Refs #631.
