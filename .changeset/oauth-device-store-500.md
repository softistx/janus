---
'@softistx/janus-oauth': minor
---

Adds the optional `OAuthDeviceAuthorizations` store capability and the RFC 8628 error codes (device authorization grant groundwork, #500).

- `OAuthStore` gains four optional methods (`insertDeviceAuthorization`, `findDeviceAuthorization`, `decideDeviceAuthorization`, `pollDeviceAuthorization`), all or none: `assertOAuthStore` refuses a store with only some. The memory store implements them, and `@softistx/janus-oauth/conformance` gains a `device` group that a store without the capability skips with a reason.
- `OAuthErrorCode` gains `authorization_pending`, `slow_down`, `expired_token` and `unauthorized_client`.
- `OAuthClientGrantType` gains a member, `'urn:ietf:params:oauth:grant-type:device_code'`, which `createClient` and dynamic registration accept. A code that switches exhaustively over `OAuthClientGrantType` or `OAuthErrorCode` must handle the new members.
- Nothing serves the device grant yet: the endpoint and the grant follow.
