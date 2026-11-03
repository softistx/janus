# Roadmap

Where `@nxgt/janus-oauth` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

- **The store** — the `OAuthStore` port, its in-memory reference and the
  conformance suite for adapters. Not yet published.

## Next

- **The authorization server** — authorization with PKCE on top of your
  `@nxgt/janus` sign-in, with a headless consent step your application
  renders; the token endpoint; `authenticate(request)` for the API that
  accepts the tokens.
- **Refresh, revocation and grants** — rotating refresh tokens with reuse
  detection, token revocation, and listing and revoking what a user allowed.
- **Client registration** — clients identified by a metadata document URL, and
  dynamic registration restricted to known redirect URIs.
- **Endpoints and discovery** — fetch-style handlers and the protected-resource
  metadata document.
- **A MongoDB store** — `@nxgt/janus-oauth-mongo`.

## Later

Nothing queued.

## Not planned

- **A consent screen** — your application renders it; the package is headless.
- **A Redis store** — OAuth records are durable data, not cache.

## Shipped

Nothing yet.
