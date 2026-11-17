---
"@softistx/janus-oauth": minor
---

GraphQL shows and selects RFC 9396 `authorization_details`. `OAuthRequest` and `OAuthDeviceRequest` gain `authorizationDetails: String`, the validated details as a JSON array string (`null` when none were asked): render every one. `approveOAuthDeviceRequest` takes an optional `authorizationDetails: String`, a JSON array string of the elements to allow (a subset of what was asked; a detail that was not asked for answers `NOT_FOUND`, a string that is not a JSON array of objects `BAD_USER_INPUT`). `scopes: []` is no longer refused before the lookup unless `authorizationDetails` is `"[]"` too, so a request that asked only for details is approved with `scopes: []`; an empty consent of a code that asked for none is still `BAD_USER_INPUT`. `approveOAuthRequest` takes no selection yet.
