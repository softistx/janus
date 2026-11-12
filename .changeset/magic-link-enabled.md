---
'@softistx/janus': minor
'@softistx/janus-hono': patch
'@softistx/janus-graphql': patch
'@softistx/janus-telemetry': patch
---

`janus({ magicLink: { enabled: false } })` switches magic-link sign-in off (#684). `magicLink.request`, `prepare` and `confirm` then throw the new `MagicLinkDisabledError` (`MAGIC_LINK_DISABLED`, status 404) before any store access, so nothing is counted, issued, spent or sent. `auth.magicLink.enabled` exposes the state so a UI can hide the button. The default is `true`: nothing changes for current consumers. `janus-hono` and `janus-graphql` answer the code with its 404 through `statusOf`, and `janus-telemetry` records it as a refusal, not a failure. An exhaustive switch over `JanusErrorCode` must handle `MAGIC_LINK_DISABLED`.
