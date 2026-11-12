---
"@softistx/janus-graphql": patch
---

Widen the peer ranges to `@graphql-tools/utils` `>=10.0.0 <14` and `@envelop/core` `^5.0.0 || ^6.0.0`; the tests now run on utils 13 and envelop 6. `janusMaskError()` now fits envelop 6's `useMaskedErrors` (which passes the context where Yoga and envelop 5 pass `isDev`): a context in third place is no longer read as `isDev`. New type `JanusMaskError`.
