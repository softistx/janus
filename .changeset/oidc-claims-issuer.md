---
'@softistx/janus-oidc': minor
---

`claims` receives the issuer as a third argument, `claims(user, scopes, { issuer })`, on both userinfo and the ID Token, so a provider over several issuers (`issuers()`) can look the user up within that issuer's partition. New type `OidcClaimsContext`. A callback taking fewer arguments keeps working.
