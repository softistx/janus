---
'@softistx/janus-graphql': minor
---

`useJanus({ auth })` and `janusConnection({ auth })` accept a function of the request's context, `(ctx) => instance`, besides a `janus()` instance, so one GraphQL server serves several issuers and picks the instance per request (`ctx.request` over HTTP; the connection's `extra` and `connectionParams` over graphql-ws). It may be async, runs once per context when `user()` or `session()` first asks, and answers a `TypeError` when it returns nothing. `useJanus({ types })` names the user types the directives may use when there is no instance at start-up. A renewed session cookie is sent with the cookie of the instance that renewed it. A plain instance works as before. New types `AuthSource` and `AuthContext`.
