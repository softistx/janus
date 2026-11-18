---
'@softistx/janus-oauth': minor
---

`oauthResolvers({ beforeApprove(approval, ctx) })` runs once before `approveOAuthRequest` and `approveOAuthDeviceRequest`, with the flow, the viewer, the pending request (client, resource, scopes, authorization details, expiry) and the viewer's selection. Throw to refuse: a GraphQL error reaches the client unchanged, an `OAuthError` of code `invalid_authorization_details` or `invalid_scope` answers `BAD_USER_INPUT`, and the request stays pending so it can still be denied. In the device flow the user code is looked up once after `beforeUserCodeLookup`, so the throttle counts the call once. New types `OAuthApproval` and `OAuthApprovalRequest`.
