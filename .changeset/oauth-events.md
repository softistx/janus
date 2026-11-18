---
'@softistx/janus-oauth': minor
---

`createOAuthServer({ events })` takes a listener, sync or async, or a list of them, called after each write with `{ id, type, occurredAt, issuer, clientId?, userId?, data }`. Eight types: `oauth.grant.created`, `oauth.grant.revoked`, `oauth.request.denied`, `oauth.refresh.reused`, `oauth.client.loginFailed`, `oauth.device.decided`, `oauth.token.exchanged` and `oauth.client.registered`. Events hold ids and codes, never a token, a secret, a signing key or an IP address; each names its issuer. A listener that throws fails nothing: it is an `OAUTH_EVENT_FAILED` process warning. Exports `OAuthEvent`, `OAuthEventType`, `OAuthEventListener` and `OAuthEvents`. Additive: no option, no store method and no event is required. [#895](https://github.com/softistx/nxgt-janus/issues/895)
