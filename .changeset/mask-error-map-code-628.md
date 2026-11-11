---
'@softistx/janus-graphql': minor
---

`janusMaskError({ mapCode })` puts an application's own code (and optionally message and HTTP status) on any `GraphQLError` the mask returns, keeping nodes, path and `originalError`; and `janusErrorOf(error)` is exported: the `JanusError` under a resolver's error, or `undefined`. Fixes #628
