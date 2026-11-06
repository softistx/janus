---
'@softistx/janus': minor
'@softistx/janus-hono': patch
'@softistx/janus-telemetry': patch
---

`social.complete` takes an optional `purpose` (`'signIn'` or `'link'`) and refuses a flow of the other kind with the new code `FLOW_PURPOSE_MISMATCH` (`SocialError`, 400, `flowSpent: true`), before the provider is called and before any link or session. `start` and `link` answer the same kind of `flow` string and only `complete` told them apart, so an endpoint meant to finish a link could sign in a sign-in flow. Left out, either kind is accepted as before. A `switch` over `JanusErrorCode` must handle the new member. `janus-hono` treats it as a visitor's refusal (a `?socialError=` redirect), and `janus-telemetry` as a `refusal`. Fixes #391.
