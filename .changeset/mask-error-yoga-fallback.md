---
"@softistx/janus-graphql": patch
---

`janusMaskError()` without a `fallback` now masks like Yoga's own `maskError`: an error thrown in the context factory answers HTTP 500 again (not 200), `extensions.http` is kept, `isDev` shows the original error, and nested `GraphQLError` chains are kept. Passing Yoga's `maskError` as `fallback` is no longer needed (#540).
