---
"@softistx/janus-oauth": minor
---

Add `accessTokens.scopes`, a narrow-only hook that sets the scopes of each access token. It receives `{ subject, subjectType?, clientId, audience, scopes }` and returns a subset of `scopes`; the result is the token's `scope` claim and record, and the token response's `scope`. It runs before `claims` on the code, refresh, device code, token exchange and client credentials grants, for opaque and JWT tokens. The result is de-duplicated and sorted alphabetically (the `scope` claim and the response). A scope outside `scopes` throws a `TypeError` (never widened), an empty result answers `invalid_scope`, and a refresh token keeps the grant's scopes as the upper bound. Without the hook nothing changes. Exports `AccessTokenScopesHook` and `AccessTokenScopesContext`.
