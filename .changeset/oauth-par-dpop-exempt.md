---
'@softistx/janus-oauth': minor
---

`pushedAuthorizationRequests.required` and `dpop.required` also take a function of the client, `(client: OAuthClientInfo) => boolean`, so a server can require PAR or DPoP by default and exempt named clients (an older confidential client, a device or CLI client): `true` requires it of that client, `false` exempts it. A client's own `requirePushedAuthorizationRequests` or `dpopBoundAccessTokens` still adds the requirement, and an unknown client stays required. The function is called per request at `/authorize` and at the code, refresh, device, client credentials and token exchange grants. Discovery advertises `require_pushed_authorization_requests: true` only for `required: true`, and `oauth.pushedAuthorizationRequests.required` and `oauth.dpop.required` read `true` only then (a function reads `false`). Additive: a boolean keeps its meaning.
