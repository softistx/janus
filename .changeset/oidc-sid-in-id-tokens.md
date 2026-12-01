---
'@softistx/janus-oidc': minor
'@softistx/janus-oauth': minor
'@softistx/janus-oauth-mongo': minor
---

`sid` in ID Tokens, so Back-Channel Logout can advertise session support. `@softistx/janus-oauth` gains an optional `sid` on `OAuthOpenIdFields` and on `ApproveOptions` (`approve`, `approveDevice`, and the GraphQL `approveOptions`); it defaults to the janus session id of the `Authenticated` that `consent()` answered, and travels from the code to the access and refresh tokens like `authTime`, `amr` and `acr`. `OAuthTokenResponseContext` exposes it. `@softistx/janus-oidc` puts it in the ID Token as `sid` (on a refresh too), reserves the `sid` claim so `claims()` cannot forge it, lists it in `claims_supported`, and discovery now publishes `backchannel_logout_session_supported: true` beside `backchannel_logout_supported`, so clients that registered `backchannel_logout_session_required` are reached when `backchannelLogout` gets the same `sid`. An approval made with a bare user (no `Authenticated`) carries none. [#1112](https://github.com/softistx/janus/issues/1112)

Migration:

- `@softistx/janus-oauth-mongo`: run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)` in the partitioned layout) before deploying, or the older validators refuse the new `sid` field on codes, tokens and device authorizations (code 121).
- A third-party store must keep the optional `sid` on codes, access and refresh tokens and an approved device authorization, and pass the extended conformance cases `codes.openIdRoundTrip`, `tokens.openIdRoundTrip` and `device.approve`.
- A `claims()` function that returned `sid` now has it dropped, as `acr` is.
- Not included: deriving the `clientIds` of a session from its grants (a follow-up).
