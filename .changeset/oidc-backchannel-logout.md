---
'@softistx/janus-oidc': minor
'@softistx/janus-oauth': minor
'@softistx/janus-oauth-mongo': minor
---

OpenID Connect Back-Channel Logout 1.0: `createOidcProvider({ backchannelLogout })` adds `provider.backchannelLogout(oauth, { subject, sid?, clientIds, keys? })`, which signs a logout token (`typ: logout+jwt`, `events`, `sub` and/or `sid`, 2 minutes, never a `nonce`) with the issuer's current key and POSTs it, form-encoded, to each client's `backchannel_logout_uri` with a timeout, bounded retries and a concurrency of 8 through an address-guarded `fetch` by default (private, loopback and link-local addresses are refused; `allowPrivateAddresses: true` or your own `fetch` replaces it). It answers one result per client (`delivered`, `failed` or `skipped`) and never throws for one client's failure. Discovery then publishes `backchannel_logout_supported`, not `backchannel_logout_session_supported`: the ID Tokens carry no `sid`, so a `backchannel_logout_session_required` client is skipped unless you issue the `sid` through `claims()` and pass it. A result's `error` is a fixed word (`network`, `timeout`, `status <n>`, `store`, `signing`, `invalid uri`, `blocked`; an address the guard refuses is `blocked`, final and not retried), `@softistx/janus-oauth` exports the guard as `createGuardedFetch` (options `GuardedFetchOptions`: `resolve`, `transport`, `allowHosts`, `allowPorts`), and its pinned transport now sends a string, bytes or `URLSearchParams` request body. `tokenLifetime` is capped at 10 minutes. A client registers `backchannelLogoutUri` (`https:` only, no fragment) and `backchannelLogoutSessionRequired` on the record, `createClient`, and dynamic registration (`backchannel_logout_uri`, `backchannel_logout_session_required`); a client metadata document ignores both. [#1110](https://github.com/softistx/janus/issues/1110)

Migration:

- `@softistx/janus-oauth-mongo`: run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` in the partitioned layout) before deploying, or the older `oauthClients` validator refuses the two new fields (code 121).
- A third-party client store must keep `backchannelLogoutUri` and `backchannelLogoutSessionRequired` and pass the new conformance case `clients.backchannelLogoutRoundTrip`.
- `OAuthClientInfo` gains the two optional fields; `OidcProvider` gains `backchannelLogout`, so a hand-built provider double must add it.
