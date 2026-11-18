---
'@softistx/janus-oauth': minor
---

`oauthResolvers({ approveOptions })`: a hook, called once per approval after `beforeApprove` in both `approveOAuthRequest` and `approveOAuthDeviceRequest` with the same `(approval, ctx)` (it may be async), that answers `{ amr, acr, authTime }`. They are passed to `approve` / `approveDevice`, so the code, the tokens and the ID token carry them; `undefined` keeps today's behaviour. `OAuthApprovalRequest` gains the optional `acrValues`, `maxAge`, `prompt` and `loginHint` (authorization-code flow), and `OAuthApproveOptions` is exported from `@softistx/janus-oauth/graphql`.
