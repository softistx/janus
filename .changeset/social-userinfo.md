---
'@softistx/janus-social': minor
---

OIDC connections: add an opt-in `userinfo: true` record field. After the ID token is verified, the issuer's userinfo endpoint is called through the guarded fetch, its `sub` must equal the ID token's, and only the mapped claims the ID token lacks are filled (the ID token wins). A missing endpoint, a DPoP-bound access token or a failing endpoint is `PROVIDER_ERROR`.
