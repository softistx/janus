---
"@softistx/janus-oauth": minor
---

JWT access tokens (RFC 9068): `accessTokens: { format: 'jwt', keys }` on `createOAuthServer` signs access tokens with the current key of a `SigningKeyStore` (`typ: at+jwt`, `kid`, claims `iss`, `sub`, `aud`, `client_id`, `scope`, `jti`, `exp`, `iat`); opaque stays the default. The record keeps the hash of the JWT, so `OAuthStore` is unchanged, and `authenticate` verifies the signature (the key published at that instant) and still checks the store, so revocation holds. `createOAuthEndpoints` adds `jwks` (with JWT tokens) and `introspect` (RFC 7662, off unless `introspection: { authorize }` is given), and the metadata adds `jwks_uri` and `introspection_endpoint`. `OAuthServer` gains `introspect(params)` and `jwks`. Refs #553.

`introspection.authorize` may answer `{ resources }` to admit a caller for the tokens of those resources only (RFC 7662 §4); `oauth.introspect(params, { resources? })` is the same without HTTP.
