---
'@softistx/janus-oauth': minor
'@softistx/janus-oauth-mongo': minor
---

Revoking an OAuth grant is final. Approving again after a revocation (or with a narrower or differently bound consent) now opens a new grant under a new id instead of re-opening the revoked one, so a code, a refresh token, an access token or a device authorization issued before the revocation is refused and never stands again. `upsertGrant` of the memory and MongoDB stores replaces a revoked grant by a new one (a standing grant still keeps its id), `approveDevice` names a new grant when the standing one is revoked or narrowed, and the store conformance suite replaces `grants.reopenRevoked` and `grants.upsertKeepsIdentity` with `grants.upsertReplacesRevoked` and `grants.upsertRevokedNewId`. A custom store must do the same: never clear `revokedAt` in `upsertGrant`. A first code issued before a narrower re-consent is now refused (`invalid_grant`) instead of answering the narrower scope. Artifacts without any new field keep working: nothing changes in stored data.
