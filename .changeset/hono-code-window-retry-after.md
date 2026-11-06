---
"@softistx/janus-hono": patch
---

`bodyOf()` and `janusErrors()` pass `retryAfter` on for a `CODE_INVALID` refused by the per-user app-code window (with the `Retry-After` header), beside `attemptsLeft`.
