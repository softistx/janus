---
'@softistx/janus-social': minor
---

Verify the ID token of an upstream OpenID Connect connection before any claim is trusted: signature against the issuer's keys, algorithm pinned (default RS256, PS256, ES256, EdDSA; `none` and `HS*` refused), `iss` byte for byte, `aud` and `azp`, `iat` no later than the clock tolerance (default 30 s, at most 300 s), `exp`, `nbf`, the nonce, the optional `at_hash`, and the connection's fixed step-up. Every failure is a `PROVIDER_ERROR` `refused` that names the check, never a token, claim or key. Internal building block; the presets are unchanged and nothing is exported yet.
