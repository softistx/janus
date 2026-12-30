---
'@softistx/janus-oauth': minor
---

`AuthorizationView`, `OAuthDeviceRequestView` and the `approval.request` given to
`beforeApprove` and `approveOptions` now carry `createdAt`, when the pending
request was made. For a pushed request (PAR) it is the time `/authorize`
redeemed the `request_uri`, not the time of the push.
