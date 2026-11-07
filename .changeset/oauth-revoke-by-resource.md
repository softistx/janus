---
'@softistx/janus-oauth': minor
'@softistx/janus-oauth-mongo': minor
---

**Breaking for a custom OAuthStore**: it must implement `revokeGrantsByResource` (`assertOAuthStore` checks it).

Add `OAuthStore.revokeGrantsByResource(selector, at, { dryRun })`: revokes every standing grant, access token and refresh token whose resource equals (or differs from) a given one, answers the counts, counts without writing under `dryRun`, and changes nothing the second time. The selector is `{ equals }` or `{ differs }`, exactly one key and a string: anything else is a `TypeError`, not a `StoreFailure`. New types `OAuthResourceSelector` and `OAuthResourceRevocation`. Implemented in the memory and MongoDB stores and covered by the conformance suite. Fixes #467.
