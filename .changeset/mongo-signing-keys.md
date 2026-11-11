---
"@softistx/janus-oauth-mongo": minor
---

`createMongoSigningKeys(db, { encryptionKey, partition? })`: the `SigningKeyStore` of `@softistx/janus-oauth` over MongoDB, for JWT access tokens. Private JWKs are encrypted with AES-256-GCM (WebCrypto, a fresh 12-byte IV per record, the partition and `kid` as additional data), so no private member is stored in the clear; `encryptionKey` is 32 bytes, checked at wiring. A key that does not decrypt throws `StoreFailure`. Adds the `oauthSigningKeys` collection (a seventh in `oauthCollections` and `syncMongoOAuth`; the sync creates it). Refs #504, fixes #554.
