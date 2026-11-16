# Roadmap

Where `@softistx/janus-oauth` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

Nothing yet.

## Next

- **Token exchange** — RFC 8693 delegation and impersonation, with a policy hook; for service-to-service calls and agents acting for a user. [#507](https://github.com/softistx/nxgt-janus/issues/507)
- **Rich authorization requests** — RFC 9396 `authorization_details`, declared per resource and passed to the consent step and to tokens. [#508](https://github.com/softistx/nxgt-janus/issues/508)
- **A Drizzle store** — `OAuthStore` on PostgreSQL, for applications without MongoDB.
- **Events and webhooks** — OAuth events (grant created, revoked, token reuse) through `@softistx/janus-webhooks`.
- **Telemetry attributes** — spans and security events for the flow through `@softistx/janus-telemetry`.

## Later

- **A Redis store** — only if the Mongo store's TTL indexes prove too coarse for the short-lived records (codes, requests).

## Not planned

- **A consent screen** — your application renders it; the package is headless.

## Shipped

- **No refresh token for a client that cannot use it** (0.16.0) — a client whose explicit `grantTypes` leaves out `refresh_token` gets an access token alone from the code and device grants: no `refresh_token` in the answer, no refresh row stored. Breaking for the token response type (`refresh_token?`) and the `tokenResponse` hook context (`tokens.refreshToken` may be `null`); the store port does not change, and a third-party store passes the new conformance case `grants.accessOnly`. [#799](https://github.com/softistx/nxgt-janus/issues/799)
- **DPoP** (0.15.0) — RFC 9449 sender-constrained tokens: `createOAuthServer({ dpop: { algorithms, proofLifetime, required, nonce, replay } })` binds access tokens (and a public client's refresh token) to the key of a per-request proof, with `dpop_jkt` at `/authorize` and `/par`, a per-client `dpopBoundAccessTokens`, the `DPoPReplayCache` port (memory here, Mongo in `@softistx/janus-oauth-mongo`), stateless server nonces, `oauth.authenticateRequest()`, `protectedResource({ dpop })`, DPoP in `bearerCaller`, introspection (`cnf`) and `@softistx/janus-oidc`'s userinfo. `token_type` widens to `'Bearer' | 'DPoP'` and `cnf` joins the reserved JWT claims; MongoDB deployments run `syncMongoOAuth`. [#506](https://github.com/softistx/nxgt-janus/issues/506)
- **Pushed authorization requests** (0.14.0) — RFC 9126: `createOAuthServer({ pushedAuthorizationRequests: {} })` adds the `/par` endpoint, `oauth.pushAuthorizationRequest()` and the `request_uri` redemption at `/authorize` (used once, 60 s by default), with the error code `invalid_request_uri` and the metadata fields. Requirable for every client (`required: true`) or per client (`requirePushedAuthorizationRequests`, registered as `require_pushed_authorization_requests`). No new store method; third-party stores must pass the two new conformance cases; MongoDB deployments run `syncMongoOAuth`. [#505](https://github.com/softistx/nxgt-janus/issues/505)
- **A client's `grantTypes` enforced** (0.13.0) — `/authorize` and the code and refresh grants answer `unauthorized_client` for a client that does not list them, before anything is spent. An absent list still means `authorization_code` and `refresh_token`; an explicit list is taken as written, so a client that refreshes lists `refresh_token`. A list with neither `authorization_code` nor the device URN is refused at `createClient` and registration. Breaking for explicit lists without `refresh_token`. [#790](https://github.com/softistx/nxgt-janus/issues/790)
- **An empty consent keeps the standing grant** (0.12.1) — `/authorize` and `/device_authorization` refuse a request with no scope (`invalid_scope`), and `approve`, `approveDevice` and both GraphQL approve mutations refuse an empty `scopes` instead of revoking the grant the user already gave; the request stays pending. A resource with `scopes: []` is a wiring `TypeError`. [#791](https://github.com/softistx/nxgt-janus/issues/791)
- **Device authorization grant** (0.12.0) — RFC 8628 for clients with no browser of their own (CLIs, TVs): `createOAuthServer({ deviceAuthorization: { verificationUri } })` adds the `/device_authorization` endpoint and the `device_code` grant on the token endpoint, opt-in per client. Headless like the consent step: your application renders the verification page with `oauthDeviceRequest`, `approveOAuthDeviceRequest` and `denyOAuthDeviceRequest`. The store methods are optional, so existing stores keep working; the memory and Mongo stores implement them (MongoDB deployments run `syncMongoOAuth`). Dynamic client registration (`dynamicClients`) is off by default, and every revocation also spends the device approvals it holds. [#500](https://github.com/softistx/nxgt-janus/issues/500)
- **Bound grants and a one-call MCP caller** (0.11.0) — `approve(…, { bound })` binds a grant to the object the user picked (a workspace, say), with `principal.bound` and `principal.clientName`, `grants.list(user, { bound })`, `grants.revokeAllBound` and `grants.listBound`, the optional store capability `listBoundGrants` with its conformance cases, and `bound` in the GraphQL consent and connected-applications fields (`oauthResolvers({ bound })`). `bearerCaller()` resolves an API key or an OAuth token to one `BearerCaller` (or the 401 / 503 to send), `mcpClientDefaults` gives the redirect URIs and metadata hosts of common MCP clients, and `ProtectedResource.scopes` is exposed. Additive; MongoDB deployments run the sync to create the index.
- **Listing clients and grants by client** (0.10.0) — for an admin console: `oauth.grants.listClients`, `listForClient` and `revokeForClient`, backed by the optional store methods `listClients`, `listClientGrants` and `revokeClientGrants` (cursor pages of `{ items, nextCursor }`), and a `grantTypes` field on a client that dynamic registration and `createClient` record. Existing stores keep working; the memory and MongoDB stores implement them. [#706](https://github.com/softistx/nxgt-janus/issues/706)
- **Custom claims in JWT access tokens** (0.10.0) — `accessTokens: { format: 'jwt', keys, claims }` adds claims such as `roles` to every access token at signing time, on issue and refresh, from `{ subject, clientId, scopes, audience }`; a reserved claim (`RESERVED_ACCESS_TOKEN_CLAIMS`) is refused with a `TypeError`. Introspection does not return them. [#705](https://github.com/softistx/nxgt-janus/issues/705)
- **One decryption per signed token** (0.8.0) — `SigningKeyStore.findCurrentKey(now)` reads the `current` key alone, so JWT access tokens (and ID Tokens in `@softistx/janus-oidc`) no longer decrypt every published key. Breaking for third-party `SigningKeyStore` adapters: add `findCurrentKey`; the memory store and `createMongoSigningKeys` have it, and the conformance suite checks it. [#631](https://github.com/softistx/nxgt-janus/issues/631)
- **OpenID Connect** (0.7.0) — the hooks in this package: the optional record fields `nonce`, `authTime`, `amr` and `acr`, the `tokenResponse` hook, `defaultResource`, and `client_secret_basic` client authentication with a confidential client required to introspect. The [`@softistx/janus-oidc`](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-oidc/README.md) companion, published beside it ([getting started](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-oidc/docs/guide/getting-started.md)) (ID tokens, userinfo, discovery), so this package stays OAuth only. [#502](https://github.com/softistx/nxgt-janus/issues/502), [#556](https://github.com/softistx/nxgt-janus/issues/556)
- **Several issuers in one process** (0.6.0) — `createOAuthIssuers()` resolves each request's issuer (from the host, say), builds its server once and keeps it in an in-process LRU cache with an idle limit; `oauthResolvers()` takes a function to pick the server per request. [#503](https://github.com/softistx/nxgt-janus/issues/503), [#555](https://github.com/softistx/nxgt-janus/issues/555)
- **JWT access tokens and signing keys** (0.5.0) — RFC 9068 access tokens beside opaque ones, and a signing-key port with rotation and JWKS publication; a Mongo adapter encrypts keys at rest. The signing-key port, its memory reference, rotation and `publicJwks()`, JWT issuance (`accessTokens: { format: 'jwt', keys }`) and the `jwks` and `introspect` endpoints are in; the encrypted Mongo adapter, `createMongoSigningKeys` in `@softistx/janus-oauth-mongo` (0.5.0), is in. [#504](https://github.com/softistx/nxgt-janus/issues/504)

Newest first; from the first release on, the package's CHANGELOG holds every one.

- **Revoke by resource** (0.4.0) — `OAuthStore.revokeGrantsByResource`,
  with a dry-run count, for a change of the resource URL.

- **Moved to `@softistx` on GitHub Packages** (0.3.0) — formerly
  the `@nxgt` scope on npm; same names under the new scope, published privately.

- **The first release, v0.1.0.** The OAuth 2.1 authorization server add-on: the store port with its memory reference and conformance suite, authorization with PKCE and a headless consent step, rotating refresh tokens, revocation and grants, client registration (metadata documents and restricted dynamic registration), fetch-style endpoints with the protected-resource helpers of an MCP server, and GraphQL for the consent and connected-applications screens. The MongoDB store is `@softistx/janus-oauth-mongo`.
