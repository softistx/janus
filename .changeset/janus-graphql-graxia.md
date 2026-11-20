---
"@softistx/janus-graphql": minor
---

Add a graxia entry point, `@softistx/janus-graphql/graxia`, for servers built on `@graxia/core` (what `@alxia/graphql` 0.17 serves GraphQL with): `janusGraxia(options)`, a plugin that puts `ctx.janus` on the context (`onContext`) and renews the session `Set-Cookie` on the response (`onResponse`) as `useJanus()` does under Yoga, with `auth` as an instance or a function of the context; `guardGraxiaSchema(schema, options)`, which applies `@authenticated`, `@fresh` and `@permission` before `createGraxia()` (the plugin refuses to start over a schema that uses them and was not guarded); and `janusGraxiaMaskError({ report?, fallback?, mapCode? })`, a `maskError` for `createGraxia()` with `janusMaskError()`'s behaviour. `@graxia/core` `^0.9.0` is an optional peer; the Yoga/envelop plugin is unchanged. [#1000](https://github.com/softistx/nxgt-janus/issues/1000)
