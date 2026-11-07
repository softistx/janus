---
'@softistx/janus-oauth': minor
'@softistx/janus-oauth-mongo': minor
---

Add `OAuthStore.revokeGrantsByResource(selector, at, { dryRun })`: revokes every standing grant, access token and refresh token whose resource equals (or differs from) a given one, answers the counts, counts without writing under `dryRun`, and changes nothing the second time. Implemented in the memory and MongoDB stores and covered by the conformance suite. A custom `OAuthStore` must now implement it (`assertOAuthStore` checks it). Fixes #467.
