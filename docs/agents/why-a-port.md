# Why this repository has a port

## Why this repository has a port and nxgt-data does not

`nxgt-data/AGENTS.md` forbids what this repository *is*:

> Every package is standalone: it depends on no sibling, only on the library it
> wraps, as a peer. […] Another database library is another package. […] Never
> factor across packages.

Under those rules there is no persistence port to reuse — and there must not be
one. The divergence is deliberate, and here is the argument:

> nxgt-data wraps libraries. Each package's input is a driver the application
> already chose, so a port there would be an abstraction over something the
> consumer can already see. Janus's input is a **behaviour** — storage — and its
> consumers are other repositories, not people who read its source. **The port is the product.**

What nxgt-data forbids and this repository keeps forbidding: **factoring across
packages**. `@softistx/janus-mongo` depends on `@softistx/janus` as a **required
peer**, exactly as `@nxgt/mongo-kit` depends on `@softistx/mongo`, and **defines no
class of its own** — it throws the peer's, so `instanceof` holds across the two.

### The other three declared divergences

Declared here so the review agent does not flag them on every pass.

| Divergence | Reason |
| --- | --- |
| `null`, not `undefined`, for an absence | `@softistx/mongo`'s `findById` answers `undefined`. Here it is `null`, because `undefined` is what a missing property **and** a function with no `return` both produce: a store that forgets to answer would report "not found" by accident. `null` has to be written on purpose |
| Standard Schema, not Zod as a peer | The audience is outside. Accepting Zod *or* Valibot *or* ArkType beats imposing one. Precedent in the parc: `@softistx/httpyz` already validates its responses this way |
| A redefined `CursorPage` | We cannot depend on a package from another repository for four fields. Deliberate duplication, recorded in `duplication.md` |
