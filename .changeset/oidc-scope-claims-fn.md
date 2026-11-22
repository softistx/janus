---
'@softistx/janus-oidc': minor
---

`scopeClaims` also accepts a function `({ issuer }) => table` (sync or async), so a multi-tenant issuer whose tenants declare their own claims, and the scope that releases each one, at run time can release them. Discovery's `claims_supported`, the ID Token and userinfo read the table of the issuer the request went through; the standard scopes are still added, and a result that is not a table of claim-name lists rejects the request with a `TypeError`. The static table works unchanged. `OidcProviderOptions['scopeClaims']` is now a union of the table and the function. New type export: `OidcScopeClaims` (#1046).
