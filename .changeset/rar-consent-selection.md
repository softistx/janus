---
'@softistx/janus-oauth': minor
---

RFC 9396 on the redirect consent and on connected applications. `approveOAuthRequest` takes `authorizationDetails: String`, a JSON array string of the elements the viewer allows (a subset of `oauthRequest.authorizationDetails`, as `approveOAuthDeviceRequest` does): omitted allows all, `"[]"` none, and a detail the request did not ask for is `BAD_USER_INPUT`. The grant keeps exactly the approved details. `OAuthGrantView` and `OAuthClientGrantView` gain `authorizationDetails` (`[]` for none), and the GraphQL `OAuthConnectedApp` gains `authorizationDetails` (a JSON array string, `null` for none), so a connected applications screen can show what was granted. `invalid_authorization_details` from a GraphQL `approve` now answers `BAD_USER_INPUT`, as `invalid_scope` does.
