# Roadmap

Where `@nxgt/janus-oauth` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

- **The store** — the `OAuthStore` port, its in-memory reference and the
  conformance suite for adapters. Not yet published.
- **Authorization** — authorization with PKCE on top of your `@nxgt/janus`
  sign-in, a headless consent step, the code exchange, and
  `authenticate(request, { resource })` for the API that accepts the tokens.
  Not yet published.
- **Refresh, revocation and grants** — rotating refresh tokens with reuse
  detection (30 days sliding, 90 days at most), token revocation, and listing
  and revoking what a user allowed. Not yet published.
- **Client registration** — clients identified by a metadata document URL
  (fetched with SSRF guards and caching) and dynamic registration restricted
  to known redirect URIs. Not yet published.
- **Endpoints and discovery** — fetch-style handlers (metadata, authorize,
  token, register, revoke), the protected-resource metadata document and the
  `WWW-Authenticate` challenges of an MCP server. Not yet published.
- **GraphQL** — `@nxgt/janus-oauth/graphql`: type definitions and resolvers
  for the consent screen, the connected applications and an administrator's
  view of another account's grants. Not yet published.

## Next

- **A MongoDB store** — `@nxgt/janus-oauth-mongo`, written and passing the conformance suite; it ships with this package.

## Later

Nothing queued.

## Not planned

- **A consent screen** — your application renders it; the package is headless.
- **A Redis store** — OAuth records are durable data, not cache.

## Shipped

Nothing yet.
