---
'@softistx/janus-oauth': minor
---

`oauth.deny(requestId, { error, description })` refuses a pending authorization request with `unmet_authentication_requirements` (RFC 9470, OpenID Connect Core) or another authorization error, redirecting to the client with that error, `state` and `iss`. The default stays `access_denied`. Exports `DenyOptions` and `DenyError`.
