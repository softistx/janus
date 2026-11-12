---
"@softistx/janus-oauth": minor
---

A key store with no `current` signing key now makes the token endpoint answer `503 { "error": "temporarily_unavailable" }` instead of a 500. The failure is a new exported `NoSigningKeyError`, an `OAuthError` of code `temporarily_unavailable` (RFC 6749 §4.1.2.1) with `status` 503, so a multi-tenant host can test `error instanceof NoSigningKeyError` without wrapping the key store. The message is unchanged and the code is not spent. `OAuthErrorCode` gains `'temporarily_unavailable'` and `OAuthError.status` is now `400 | 401 | 503`. Fixes #683.
