---
'@softistx/janus-oauth': minor
---

The `accessTokens.claims` hook context gains the grant's optional `authTime`, `acr` and `amr`, so a JWT access token can carry `auth_time`, `acr` and `amr` (RFC 9068, RFC 9470). They are not added by default, so existing tokens do not change. Fixes #952.
