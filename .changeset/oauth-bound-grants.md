---
'@softistx/janus-oauth': minor
'@softistx/janus-oauth-mongo': minor
---

Bound grants and a bearer resolver for MCP endpoints.

- `approve(who, id, { scopes, bound })` binds a grant to one object (`OAuthBound`, `{ type, id }`); approving again with another object, or none, revokes the tokens the grant opened. `OAuthPrincipal` answers `bound` and `clientName`; `grants.list(user, { bound })`, `grants.revokeAllBound()` and `grants.listBound()`; `OAuthGrantView.bound`. The store keeps it through the new optional `listBoundGrants` capability, with three conformance cases.
- `bearerCaller({ accounts, oauth, resource })` resolves an `Authorization: Bearer` API key or OAuth access token to `{ kind, id, name, userId, scopes, bound }`, or to the 401 (with its `WWW-Authenticate` challenge) or 503 to answer. `ProtectedResource.scopes`.
- `mcpClientDefaults`, `MCP_CLIENT_REDIRECT_URIS` and `MCP_METADATA_DOCUMENT_HOSTS`: the MCP clients' redirect URIs, metadata-document hosts and lifetimes, to spread into `createOAuthServer()`.
- GraphQL: `OAuthBound`, `OAuthBoundInput`, `OAuthConnectedApp.bound`, `connectedApps(bound:)` and `approveOAuthRequest(bound:)`, turned on by `oauthResolvers({ bound: { allowed, required } })`.
- `@softistx/janus-oauth-mongo` stores a grant's `bound`, implements `listBoundGrants`, and adds the partial `bound` index on `oauthGrants`: rerun `syncMongoOAuth()` (or `syncMongoOAuthPartitioned()`) before deploying: the earlier collection validator refuses a grant with a `bound` (`Document failed validation`, code 121), and the sync replaces it and creates the index. `bearerCaller` reads the API key `scopes` and `bound` of the matching `@softistx/janus` release, so upgrade both together.

The new members of `OAuthPrincipal`, `OAuthGrantView`, `OAuthGrants` and `ProtectedResource` are required: a hand-written test double of one of them needs them too.
