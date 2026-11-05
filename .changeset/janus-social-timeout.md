---
"@softistx/janus-social": minor
---

Every request to the identity provider has a timeout: the new `timeout` option (milliseconds, `10000` by default) on the presets, `oidcProvider()` and `oauth2Provider()`. It covers discovery, the token request, the JWKS, GitHub's API calls and the `fetch` handed to `identity`. A request past it fails as `PROVIDER_ERROR` with the reason `unreachable`.
