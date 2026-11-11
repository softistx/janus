---
'@softistx/janus-oidc': minor
---

Sign ID Tokens with `findCurrentKey`, one decryption per token instead of one per published key; the signing-key store you pass must implement it (`@softistx/janus-oauth` with `findCurrentKey`). This is a minor, not a patch: the package's peer range on `@softistx/janus-oauth` moves to the release with `findCurrentKey` (^0.8.0), so a patch would break installs of ^0.1.0 consumers. Refs #631.
