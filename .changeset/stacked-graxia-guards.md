---
'@softistx/janus-graphql': minor
---

`janusGraxia()` now accepts a schema another guard built from the one `guardGraxiaSchema()` returned (with `mapSchema()` or `toConfig()`), so two schema guards can be stacked: `otherGuard(guardGraxiaSchema(schema, options))`. It checks each field under `@authenticated`, `@fresh` or `@permission` instead of the schema object: a field or a directive added after the guard still refuses the start, and the `TypeError` now names the field (`Query.me is under … but its guard is missing`). Keep the other guard wrapping the resolvers: one that replaces a `resolve` without calling it cannot be detected. Also refused now: a code-first schema declaring the directives in `extensions.directives` and never guarded, which used to start open.
