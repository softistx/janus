---
"@softistx/janus-oauth-mongo": minor
---

The collections persist the optional OpenID Connect fields of `@softistx/janus-oauth`: `nonce` on requests, codes and tokens, `authTime`, `amr` and `acr` on codes and tokens, and a client's `tokenEndpointAuthMethod` and `secretHash`. Optional and absent when not given, so existing documents read back unchanged. Refs #556.
