---
"@softistx/janus-oidc": patch
---

No ID Token on the token-exchange grant of `@softistx/janus-oauth`: `tokenResponse` adds no `id_token` to an exchange answer, even when the new token's scopes include `openid`, because the exchanging client never saw the user authenticate. Peers `@softistx/janus-oauth` 0.17.
