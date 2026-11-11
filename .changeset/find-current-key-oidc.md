---
'@softistx/janus-oidc': patch
---

Sign ID Tokens with `findCurrentKey`, one decryption per token instead of one per published key; the signing-key store you pass must implement it (`@softistx/janus-oauth` with `findCurrentKey`). Refs #631.
