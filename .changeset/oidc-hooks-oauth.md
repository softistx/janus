---
"@softistx/janus-oauth": minor
---

OpenID Connect hooks and client authentication. Optional record fields `nonce` (request, code, tokens) and `authTime`, `amr`, `acr` (code, tokens), carried from `/authorize` and `approve(who, id, { authTime?, amr?, acr? })` (`amr` is checked: an array of strings) through a refresh; the store port gains these optional fields only, and `describeOAuthStores()` checks their round trip. A `tokenResponse(context)` option adds fields to the token answer, given the server's `issuer` among its data (it cannot set `access_token`, `token_type`, `expires_in`, `refresh_token` or `scope`; it runs before the tokens are stored). A `defaultResource` option stands in for a missing `resource`. `client_secret_basic` (RFC 6749 §2.3.1): `OAuthClientRecord` gains `tokenEndpointAuthMethod` and `secretHash`; `oauth.createClient()` and dynamic registration answer the plain secret once; the token, revocation and introspection endpoints read the Basic header (`exchange`, `revoke` take `credentials`; `authenticateClient()` and `basicCredentials()` are exported); a public client that sends a secret is `invalid_client`. The metadata announces `client_secret_basic`.

**Breaking (0.x minor):** `/introspect` now answers only an authenticated confidential client, and `introspection.authorize(request, client)` receives it as a second argument. To migrate: create a confidential client per resource server with `oauth.createClient()`, send its secret in the Basic header, and read the caller from the `client` argument of `introspection.authorize` instead of the Authorization header.

`DEFAULT_SIGNING_ALG` (`'ES256'`) is exported: the algorithm `rotateSigningKeys` generates by default.

Refs #556.
