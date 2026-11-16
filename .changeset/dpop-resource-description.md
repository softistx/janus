---
'@softistx/janus-oauth': patch
---

A DPoP proof refused at a resource now says which check failed: `authenticateRequest`'s `invalid_dpop_proof` refusal carries a `description` (`htm does not match`, `the proof was already used`, …, the token endpoint's own text), and `bearerCaller` puts it in the challenge as `error_description`. It never echoes the proof.
