---
'@softistx/janus-oauth': patch
---

Conformance: the `grants.reopenRevoked` case now re-consents as the same user. `grantOf()` mints a fresh `userId` on each call, so the case asked a correct store to re-open a grant under another user and failed.
