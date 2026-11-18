---
'@softistx/janus-telemetry': minor
'@softistx/janus-oauth': minor
---

`instrumentOAuth(server, options?)` in `@softistx/janus-telemetry`: one span per OAuth endpoint (`oauth.authorize`, `oauth.token`, `oauth.par`, `oauth.introspect`, `oauth.revoke`, `oauth.device`, `oauth.register`, `oauth.deny`, `oauth.denyDevice`) with `oauth.client.id`, `oauth.grant_type`, `oauth.resource`, `oauth.dpop`, `oauth.par` and `oauth.error`, `oauth.client.refused` and `oauth.dpop.refused` warnings, and an `attributes` option for the application's own. A refusal leaves the span `ok`. Never a token, code, secret, e-mail or address. `createOAuthIssuers` in `@softistx/janus-oauth` gains an `instrument(server, resolved)` option that wraps each issuer's server once, when built. [#894](https://github.com/softistx/nxgt-janus/issues/894)
