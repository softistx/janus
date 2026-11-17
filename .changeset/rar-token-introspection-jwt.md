---
"@softistx/janus-oauth": minor
---

The token endpoint, JWT access tokens, introspection and the resource carry RFC 9396 `authorization_details`. `/token` (code grant) accepts a subset parameter (an element the code does not hold is `invalid_authorization_details`), a code with details and no scope exchanges, and a token is live while the grant allows a scope or a detail. The answer, a JWT claim (section 9.1) and introspection (section 9.2) carry the details; `principal.authorizationDetails` and `caller.authorizationDetails` expose them (`[]` when none or for an API key). A store that drops the details of a code or a token is a `TypeError`. Refresh and the device flow pass the standing details through; token exchange does not read them yet.

Breaking for the types: `OAuthPrincipal`, `BearerCaller`, `OAuthTokenResponseContext` and `AccessTokenClaimsContext` gain a required `authorizationDetails`, so a hand-built double must add it. `authorization_details` is now a reserved JWT claim and a standard token field, so a hook that returned it is refused.
