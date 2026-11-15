---
"@softistx/janus-oidc": patch
---

The userinfo endpoint accepts DPoP-bound access tokens (RFC 9449) when the OAuth server has the `dpop` option: `Authorization: DPoP <token>` with the request's proof, checked through `oauth.authenticateRequest`. A refusal answers the `DPoP` challenge (`error="invalid_dpop_proof"`, `algs="…"`) and, for `use_dpop_nonce`, a `DPoP-Nonce` header; a bound token sent as `Bearer` is a 401. A server without `dpop` behaves as before. The discovery document merges `dpop_signing_alg_values_supported` from `@softistx/janus-oauth` as it is. Requires `@softistx/janus-oauth` with the same change.
