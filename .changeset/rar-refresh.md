---
"@softistx/janus-oauth": minor
---

The refresh grant reads RFC 9396 `authorization_details`: a subset of the details the refresh token holds (and the grant still allows) narrows the new access token, the rotated refresh token keeps the whole standing set, and a value outside it is `invalid_authorization_details`. A malformed, undeclared or schema-invalid parameter is refused before the refresh token is rotated.
