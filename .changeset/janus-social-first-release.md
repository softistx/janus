---
"@softistx/janus-social": minor
---

The first release: social sign-in providers for `@softistx/janus` on oauth4webapi. `google()`, `github()` and `microsoft()` presets, `oidcProvider()` for any OpenID Connect provider and `oauth2Provider()` for a plain OAuth 2.0 one, with PKCE `S256`, `state` and `nonce`, and failures as the core's `SocialError` (`PROVIDER_ERROR`, with a `reason` for logs).
