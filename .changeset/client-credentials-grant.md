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
- Three opt-ins: the server option, `resources[url].clientCredentials: true` (the audience; others and an un-opted `defaultResource` answer `invalid_target`), and `bearerCaller({ clientCredentials: true })` / `authenticate(token, { clientCredentials: true })` for the API side, which then sees a `ClientCredentialsCaller` (`kind: 'client'`, `userId: null`) or an `OAuthClientPrincipal`. Without it a client-only token is 401 `invalid_token`.
- A client-only token stops working as soon as its client is deleted, loses the grant or the scope: introspection and `authenticate` agree, and the token endpoint revokes a token issued in a race.
- Revoking a client-only grant (`revokeForClient`) does not cut the client off, it asks again: delete the client, drop the grant type or rotate the secret.
- `@softistx/janus-oidc`: `userinfo` answers a client-only token with 401 `invalid_token`.

Upgrade notes (types; a minor on 0.x):

- `OAuthPrincipal` becomes a union on `subjectType` (`OAuthUserPrincipal | OAuthClientPrincipal`).
- `OAuthServer.clientCredentials` is a new required member: a hand-built double adds it.
- `OAuthClientGrantType` gains `'client_credentials'`, `OAuthEventType` gains `'oauth.token.issued'`.
- A custom store passes the new conformance cases `clients.credentialScopesRoundTrip` and `grants.reopenRevoked`.

See "Upgrading to the client_credentials grant" in the troubleshooting page.
