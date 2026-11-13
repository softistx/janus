---
'@softistx/janus-graphql': minor
---

`socialResolvers({ auth })` accepts a `SocialAuthSource`: the instance, or a function of the GraphQL context answering the instance that serves the request (`null` or `undefined` for none), as `passkeyResolvers()` does. It runs on every social field; no instance, or one with no `social`, is `UNAUTHENTICATED`. A plain instance behaves as before, and the new `SocialAuthSource` type is exported.
