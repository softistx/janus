---
"@softistx/janus-oauth": patch
---

An empty consent no longer revokes the user's standing grant. `approve` and `approveDevice` refuse an empty `scopes` with `invalid_scope` ("allow at least one scope, or deny the request") before anything is decided, so the request stays pending and the grant keeps its tokens; `approveOAuthRequest` and `approveOAuthDeviceRequest` answer `BAD_USER_INPUT` for `scopes: []`. A request that asks for no scope is refused too (`invalid_scope`), and a resource declared with `scopes: []` is a wiring `TypeError`.

**Run-time change:** `/authorize` and `/device_authorization` without `scope` (absent, empty or blank) now answer `invalid_scope`; an empty request could never yield a token, but it was accepted and stored. A client that sends no `scope` must send the scopes the resource offers (publish them as `scopes_supported`). To refuse a consent, call `deny` / `denyDevice`, never `approve` with `[]`.
