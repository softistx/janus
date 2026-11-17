---
"@softistx/janus-oauth": minor
---

The device flow carries RFC 9396 `authorization_details`. `/device_authorization` reads the parameter as `/par` does (8 KiB, the resource's types, the client's `authorizationDetailsTypes`, the type's schema; `invalid_authorization_details` otherwise), a request may hold details and no scope, and the details are stored on the device authorization (one read-back: a store that drops them is a `TypeError`). `deviceRequest()` shows them and `approveDevice(who, userCode, { authorizationDetails })` allows a subset, with the rules of `approve`; the grant's details are replaced, and an approval of a request that asked for none keeps the standing grant's. The `device_code` token answer, the JWT claim and introspection carry the approved details.

Breaking for the types: `OAuthDeviceRequestView` gains a required `authorizationDetails`, so a hand-built view must add it.
