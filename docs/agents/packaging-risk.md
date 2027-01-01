# The highest packaging risk

## The highest packaging risk in the design

`StoreFailure` is thrown by `@softistx/janus-mongo` and tested with `instanceof`
inside `@softistx/janus`. **Two copies of that class and the whole product is wrong
about what an outage is.** Three guard rails, all mandatory from the first
commit:

1. `@softistx/janus` is a **required peer** of every adapter and integration
   (`@softistx/janus-hono`, `@softistx/janus-graphql`), never a dependency, and neither **defines an error
   class** — they throw, and test `instanceof` against, the peer's.
2. The **one-class-per-entry-point scan** that `scripts/verify-artifacts.ts`
   runs (`scripts/artifacts/classes.ts`), plus
   its peer-range checks (a range other than the one the `workspace:` spec
   produces, an exact pin, a package that lists itself).
3. An **`instanceof` probe inside the conformance suite**: the outage case
   throws from the adapter and checks identity against the class imported from
   the core.

That third one is the lesson of the sweep that produced guard rail 2: **the
probe says what breaks, the scan says whether it is present, and both are
needed** — a runtime probe passes happily on inert duplication.

The same holds for the mark `setOf()` puts on a subject set, read by
`@softistx/janus/permissions` on a value made by `@softistx/janus`. It is a
`Symbol.for` property rather than a module-level `WeakSet` for that reason:
two copies of the module still agree on a registered symbol.

`build.ts` shares the module across entry points with `splitting: true`.
Without that flag `Bun.build` inlines a shared module into every entry bundle,
which is the same hazard arriving from the build rather than from the
dependency graph.
