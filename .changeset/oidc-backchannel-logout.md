---
'@softistx/janus-oidc': minor
'@softistx/janus-oauth': minor
'@softistx/janus-oauth-mongo': minor
---

OpenID Connect Back-Channel Logout 1.0: `createOidcProvider({ backchannelLogout })` adds `provider.backchannelLogout(oauth, { subject, sid?, clientIds })`, which signs a logout token (`typ: logout+jwt`, `events`, `sub` and/or `sid`, 2 minutes, never a `nonce`) with the issuer's current key and POSTs it, form-encoded, to each client's `backchannel_logout_uri` with a timeout and bounded retries through an injectable `fetch`. It answers one result per client (`delivered`, `failed` or `skipped`) and never throws for one client's failure. Discovery then publishes `backchannel_logout_supported` and `backchannel_logout_session_supported`. A client registers `backchannelLogoutUri` (`https:` only, no fragment) and `backchannelLogoutSessionRequired` on the record, `createClient`, and dynamic registration (`backchannel_logout_uri`, `backchannel_logout_session_required`); a client metadata document ignores both. [#1110](https://github.com/softistx/janus/issues/1110)

Migration:

- `@softistx/janus-oauth-mongo`: run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` in the partitioned layout) before deploying, or the older `oauthClients` validator refuses the two new fields (code 121).
- A third-party client store must keep `backchannelLogoutUri` and `backchannelLogoutSessionRequired` and pass the new conformance case `clients.backchannelLogoutRoundTrip`.
- `OAuthClientInfo` gains the two optional fields; `OidcProvider` gains `backchannelLogout`, so a hand-built provider double must add it.
