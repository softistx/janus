---
'@nxgt/janus-graphql': minor
---

Accept API keys in the GraphQL context: `useJanus({ apiKey: true })` forwards `apiKey: true` to `auth.authenticate`, and `ctx.janus` gains `principal()` (a session or key `Principal`, narrow on `via`) and `apiKey()`. `user()` is the key's user, so `@authenticated` and `@permission` hold for a key; `session()` is `null` for one. `@fresh` and `requireFresh()` refuse a key with `STEP_UP_REQUIRED`. A refusal also carries `maxActive` (`API_KEY_LIMIT`) and `field` (`API_KEY_INVALID`) in its extensions. Off by default: without the option a key is anonymous and the context is unchanged. `JanusContext`, `JanusOnContext` and `JanusOptions` take a trailing `ApiKey` boolean (default `false`). Needs `@nxgt/janus` with API keys. HTTP only: `janusConnection()` (graphql-ws) still accepts a session only.
