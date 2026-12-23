---
"@softistx/janus-oauth": minor
---

`approve` and `approveDevice` accept `authTime: null`: the authentication time is unknown. The code and the tokens then carry none, so no `auth_time` reaches the ID Token, the `accessTokens.claims` or the `tokenResponse` hook, instead of the session's `authenticatedAt`. `approveOptions` (GraphQL) may answer it too. Leaving `authTime` out keeps the current default.

A request that sent `max_age` requires `auth_time`, so approving it with `authTime: null` is refused with an `OAuthError` of code `unmet_authentication_requirements` (`BAD_USER_INPUT` through GraphQL); the request stays pending, to be approved after a new authentication or denied. `OAuthErrorCode` gains that code: add it to a `switch` or a `Record` that must cover every one.
