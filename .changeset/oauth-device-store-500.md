---
'@softistx/janus-oauth': minor
---

Adds the optional `OAuthDeviceAuthorizations` store capability and the RFC 8628 error codes (device authorization grant groundwork, #500).

- `OAuthStore` gains four optional methods (`insertDeviceAuthorization`, `findDeviceAuthorization`, `decideDeviceAuthorization`, `pollDeviceAuthorization`), all or none: `assertOAuthStore` refuses a store with only some. The memory store implements them, and `@softistx/janus-oauth/conformance` gains a `device` group that a store without the capability skips with a reason.
- `OAuthErrorCode` gains `authorization_pending`, `slow_down`, `expired_token` and `unauthorized_client`.
- `OAuthClientGrantType` gains a member, `'urn:ietf:params:oauth:grant-type:device_code'`, which `createClient` and dynamic registration accept. A code that switches exhaustively over `OAuthClientGrantType` or `OAuthErrorCode` must handle the new members.
- The device authorization grant (RFC 8628), server side: `createOAuthServer({ deviceAuthorization: { verificationUri } })` turns it on (unset, the grant answers `unsupported_grant_type`; a store without the capability is a wiring `TypeError`), with `lifetimes.deviceCode` (default `'10m'`) and `lifetimes.devicePollInterval` (default `'5s'`). The server gains `authorizeDevice`, `deviceRequest`, `approveDevice`, `denyDevice` and `exchangeDeviceCode`, and `exchange` dispatches `grant_type=urn:ietf:params:oauth:grant-type:device_code` to it. A client opts in by listing the URN in `grantTypes`, else `unauthorized_client`. `OAuthTokenResponseContext.grantType` gains the URN: a `tokenResponse` hook that switches exhaustively on it must handle it.
- No HTTP route, GraphQL or Mongo store yet: they follow.
