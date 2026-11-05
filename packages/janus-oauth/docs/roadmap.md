# Roadmap

Where `@softistx/janus-oauth` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

- **Packages move to a private registry under the @softistx scope** — the
  `@nxgt/janus*` packages become `@softistx/janus*`, published on GitHub
  Packages; the versions on npm are deprecated and point to the new name.
  Consumers change the import scope and add the registry to their install
  configuration. [#358](https://github.com/softistx/nxgt-janus/issues/358)

## Next

- **A Drizzle store** — `OAuthStore` on PostgreSQL, for applications without MongoDB.
- **Events and webhooks** — OAuth events (grant created, revoked, token reuse) through `@softistx/janus-webhooks`.
- **Telemetry attributes** — spans and security events for the flow through `@softistx/janus-telemetry`.

## Later

- **A Redis store** — only if the Mongo store's TTL indexes prove too coarse for the short-lived records (codes, requests).

## Not planned

- **A consent screen** — your application renders it; the package is headless.

## Shipped

Newest first; from the first release on, the package's CHANGELOG holds every one.

- **Moved to `@softistx` on GitHub Packages** (next minor) — formerly
  the `@nxgt` scope on npm; same names under the new scope, published privately.

- **The first release, v0.1.0.** The OAuth 2.1 authorization server add-on: the store port with its memory reference and conformance suite, authorization with PKCE and a headless consent step, rotating refresh tokens, revocation and grants, client registration (metadata documents and restricted dynamic registration), fetch-style endpoints with the protected-resource helpers of an MCP server, and GraphQL for the consent and connected-applications screens. The MongoDB store is `@softistx/janus-oauth-mongo`.
