---
"@softistx/janus-graphql": patch
---

`janusGraphQLError()` carries `retryAfter` (and the `Retry-After` header) on a `CODE_INVALID` refused by the per-user app-code window, beside `attemptsLeft`.
