---
"@softistx/janus-oidc": minor
---

First publish. `createOidcProvider` turns a `@softistx/janus-oauth` server into an OpenID Connect provider: the ID Token (`nonce`, `at_hash`, `auth_time`, `amr`, `acr`) in the token answer, userinfo by scope, and the discovery document, for one issuer or several.
