---
"@softistx/janus-oauth": minor
---

Pushed authorization requests (RFC 9126). `createOAuthServer({ pushedAuthorizationRequests: {} })` turns on the `POST /par` endpoint (`endpoints.pushedAuthorizationRequest`, the same name as the option for its path) and `oauth.pushAuthorizationRequest(params, credentials?)`, which authenticates the client (a Basic header, or `client_id` in the body for a public client), runs the `/authorize` checks, keeps the request and answers `{ request_uri, expires_in }` (`201`, `no-store`). The client then sends the user to `/authorize?client_id=…&request_uri=…`; the request is used once and every other parameter is ignored. The metadata gains `pushed_authorization_request_endpoint` (and `require_pushed_authorization_requests` when required), which `@softistx/janus-oidc`'s discovery merges as it is.

- Options: `pushedAuthorizationRequests: { required? }` (types `OAuthPushedRequestOptions`, `OAuthPushedAuthorization`) and `lifetimes.pushedRequest` (`'60s'`, a wiring `TypeError` when longer than `lifetimes.request`).
- Requiring it: for every client with `required: true`, or per client with `requirePushedAuthorizationRequests` on the record and `createClient`, registered as `require_pushed_authorization_requests`. `/authorize` without a `request_uri` is then `invalid_request` (redirected); a client that requires it on a server with the option off is refused with "this client requires pushed authorization requests, which this server does not offer". A client metadata document cannot set the flag.
- New error code `invalid_request_uri` (`OAuthErrorCode`), shown and never redirected.
- Store: no new method. A pushed request is an `OAuthAuthorizationRequestRecord` under the id `par:` + 64 hex characters, written with `insertAuthorizationRequest` and taken with `consumeAuthorizationRequest`, and the client record carries the optional `requirePushedAuthorizationRequests`. The conformance suite gains `requests.opaqueId` and `clients.requirePushedAuthorizationRequestsRoundTrip`: **a third-party store must pass both new cases** (keep a `par:` id as an opaque string, consume it once, and read the client flag back as written, `true`, `false` and absent apart).
- Run-time note: an `/authorize` call that carries a `request_uri` now fails with `invalid_request_uri` (it used to be ignored), including on a server with the option off.

Nothing changes for a server that does not set the option, besides that note. Guide: `docs/guide/par.md`.
