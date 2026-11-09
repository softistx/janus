# Roadmap

Where `@softistx/janus-oauth` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

Nothing yet.

## Next

- **Device authorization grant** — RFC 8628 for clients with no browser of their own (CLIs, TVs): a `/device_authorization` endpoint and the `device_code` grant on the token endpoint, opt-in per client. Headless like the consent step: your application renders the verification page and calls lookup by user code, then approve or deny. The store methods are optional, so existing stores keep working; the memory and Mongo stores implement them. [#500](https://github.com/softistx/nxgt-janus/issues/500)
- **A Drizzle store** — `OAuthStore` on PostgreSQL, for applications without MongoDB.
- **Events and webhooks** — OAuth events (grant created, revoked, token reuse) through `@softistx/janus-webhooks`.
- **Telemetry attributes** — spans and security events for the flow through `@softistx/janus-telemetry`.

## Later

- **A Redis store** — only if the Mongo store's TTL indexes prove too coarse for the short-lived records (codes, requests).

## Not planned

- **A consent screen** — your application renders it; the package is headless.

## Shipped

Newest first; from the first release on, the package's CHANGELOG holds every one.

- **Revoke by resource** (next minor) — `OAuthStore.revokeGrantsByResource`,
  with a dry-run count, for a change of the resource URL.

- **Moved to `@softistx` on GitHub Packages** (next minor) — formerly
  the `@nxgt` scope on npm; same names under the new scope, published privately.

- **The first release, v0.1.0.** The OAuth 2.1 authorization server add-on: the store port with its memory reference and conformance suite, authorization with PKCE and a headless consent step, rotating refresh tokens, revocation and grants, client registration (metadata documents and restricted dynamic registration), fetch-style endpoints with the protected-resource helpers of an MCP server, and GraphQL for the consent and connected-applications screens. The MongoDB store is `@softistx/janus-oauth-mongo`.
