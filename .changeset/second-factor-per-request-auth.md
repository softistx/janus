---
'@softistx/janus-graphql': minor
---

feat(janus-graphql): `secondFactorResolvers({ auth })` and `secondFactorViewerFields({ auth })` accept a function of the GraphQL context answering the instance that serves the request ([#914](https://github.com/softistx/nxgt-janus/issues/914)), as `passkeyResolvers()` and `socialResolvers()` do, for a server that builds one `janus()` instance per tenant. `SecondFactorAuthSource` is exported; `SecondFactorResolversOptions` takes a third type parameter for the context (default as before).

Additive: an instance as `auth` is bound once at wiring, exactly as before. With a function, `null` or `undefined` is `UNAUTHENTICATED` and an instance with no `secondFactor` is a `TypeError` on that request, not at wiring. Give `useJanus()` the same function.
