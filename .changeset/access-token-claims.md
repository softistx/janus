---
'@softistx/janus-oauth': minor
---

`accessTokens: { format: 'jwt', keys, claims }`: a hook that adds claims (a `roles` array, say) to every JWT access token at signing time, as `ClaimsFor` does for an ID token. It gets `{ subject, clientId, scopes, audience }`, may be async, and runs on every issue and refresh. A claim named `iss`, `sub`, `aud`, `exp`, `iat`, `nbf`, `jti`, `client_id` or `scope` (`RESERVED_ACCESS_TOKEN_CLAIMS`) is refused with a `TypeError` and no token is stored. Introspection does not return the extra claims. Exports `AccessTokenClaimsHook`, `AccessTokenClaimsContext` and `RESERVED_ACCESS_TOKEN_CLAIMS`. [#705](https://github.com/softistx/nxgt-janus/issues/705)
