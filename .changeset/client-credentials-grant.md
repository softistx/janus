---
'@softistx/janus-oauth': minor
'@softistx/janus-oauth-mongo': minor
'@softistx/janus-oidc': patch
---

Add the `client_credentials` grant (RFC 6749 §4.4) to `@softistx/janus-oauth`: a confidential client asks the token endpoint for an access token of its own, with no user.

- Opt in twice: the server option `clientCredentials: true` (the grant is then listed in `grant_types_supported`), and per client `grantTypes: ['client_credentials']` with `allowedScopes` and `defaultScopes` on `createClient` (and on `OAuthClientRecord`, stored by `@softistx/janus-oauth-mongo`). Public clients are refused; dynamic registration and metadata documents never register the grant.
- The access token's subject is the client id, it has no refresh token or id token, `resource` (RFC 8707) or `defaultResource` sets the audience, scopes are cut to the client's allowed ones, and a DPoP-bound client or proof binds the token.
- Hooks and events see a client-only subject: `subjectType: 'client'` on `AccessTokenClaimsContext`, `OAuthTokenResponseContext` and `OAuthPrincipal`, a new `oauth.token.issued` event without `userId`. The token exchange grant refuses a client-only subject token.
- `@softistx/janus-oidc`: the `tokenResponse` hook adds no `id_token` for this grant.
