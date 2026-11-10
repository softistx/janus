---
"@softistx/janus-graphql": patch
---

Security fix: a response that answers a session token is no longer cacheable. `passkeyResolvers` and `socialResolvers` with `answerToken: true` now send `Cache-Control: no-store` on the sign-in that answers `token`, as `secondFactorResolvers` already did (through `useJanus()`'s `onResponse`, over HTTP). Cookie-only answers are unchanged.
