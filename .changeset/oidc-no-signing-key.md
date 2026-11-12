---
"@softistx/janus-oidc": patch
---

An ID Token requested from a key store with no `current` signing key now throws `NoSigningKeyError` from `@softistx/janus-oauth` (an `OAuthError` of code `temporarily_unavailable`, `status` 503) instead of a bare `Error`, so the token endpoint answers `503` rather than 500. The message is unchanged. Needs `@softistx/janus-oauth` 0.9.0, which exports the error; the peer range follows the workspace version at release. Fixes #689.
