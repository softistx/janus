---
'@softistx/janus-social': minor
---

`oidcProvider` and `oidcStepUp` (and the deprecated `clavix`) take `pushedAuthorization` and `dpop`, for OpenID Connect servers that require them. `pushedAuthorization: 'auto'` (the default) pushes the authorization request (RFC 9126) when the server's discovery says `require_pushed_authorization_requests: true`, `'always'` whenever it lists a pushed authorization request endpoint; the visitor's URL then carries only `client_id` and `request_uri`. `dpop: true` (ES256) or `{ algorithm: 'ES256' | 'EdDSA' }` sends a DPoP proof with the token request, signed by a fresh non-extractable key per exchange, with one retry on `use_dpop_nonce`. Failures stay `PROVIDER_ERROR`. Servers that do not require either are unaffected. See [Servers that require PAR or DPoP](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-social/docs/guide/par-dpop.md). [#856](https://github.com/softistx/nxgt-janus/issues/856)
