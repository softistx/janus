---
"@nxgt/janus-oauth": minor
---

The first release: an OAuth 2.1 authorization server add-on for `@nxgt/janus`. `createOAuthServer()` runs the authorization-code flow with PKCE `S256` and `resource` (RFC 8707), rotating refresh tokens with reuse detection, revocation and the user's grants; client registration by metadata document URL or by dynamic registration restricted to known redirect URIs; `createOAuthEndpoints()` and `protectedResource()` for the fetch-style endpoints and an MCP server's RFC 9728 metadata and challenges; `@nxgt/janus-oauth/graphql` for the consent and connected-applications screens; the `OAuthStore` port with an in-memory reference and the `@nxgt/janus-oauth/conformance` suite. Tokens are opaque and stored as sha256 hashes; the consent screen is yours.
