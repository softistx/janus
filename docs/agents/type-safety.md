# Type safety

## Type safety is measured, not claimed

`nxgt-data/AGENTS.md` carries the only honest way to make this an argument:

> A public method that refuses something must have a `@ts-expect-error` case in
> `test/types/`. Type safety is what the compiler rejects, not what the README
> claims: when this was last measured on `@softistx/mongo`, **seven of twelve
> plausible mistakes still compiled**.

So, from the first commit: **write the list of plausible mistakes, one
`@ts-expect-error` per mistake, and put the count in the README.** A count that
goes down is a visible regression, and a `@ts-expect-error` that stops being
used fails the typecheck instead of passing unnoticed.

**The count is checked, not trusted** (#623): `bun run check:type-counts`
(`scripts/check-type-counts.ts`, run by CI beside `changeset:private`) counts
the `// @ts-expect-error` directive lines under each `packages/*/test/types/`
(a mention of the word in a doc comment is not one) and fails when the total
differs from the number the package README's *Type safety, counted* section
opens with ("Sixty-nine plausible mistakes…"), or when a `test/types/<folder>/`
with a `fixtures.ts` states another ("**Forty-five plausible mistakes, …**").
The README and `fixtures.ts` are the source of truth to edit: write the number
in words, and keep each file's "Cases a–b of the <total>" header on it.

`packages/janus/test/types/refusals.ts` is that list. It also holds the shapes
that **must keep compiling**: a refusal that also refuses the correct call is
not type safety, it is a bug.

What this commits us to in the code:

- Each user type's schema travels through everything: `auth.staff.signIn`
  takes a `username`, and `authenticate` answers a union narrowed by
  `user.type`.
- Refusals land **on the offending key**, by template-literal types intersected
  into the parameter (`config: C & Checked<C>`), because `janus` infers its
  argument and excess-property checks therefore do not fire. Measured pattern:
  `nxgt-data/packages/mongo-kit/src/config/types.ts:46`.
- **A name the user picks from a list goes in a constraint, not only in a
  check.** An editor completes from a type parameter's constraint; a check
  intersected into the parameter refuses the same mistakes and completes
  nothing, since the literal being typed meets it first. `defineModel` types
  `types` as `Ts extends ModelTypesOf<Subjects[number], Ts>`, and
  `src/permissions/completions.model.spec.ts` and
  `completions.questions.spec.ts` ask the language service what it offers —
  measured, like the refusals.
- A login must name a **top-level, required string field** of the schema,
  refused at compile time: `password: { login: 'emial' }` is a type error on
  `login`. So is a schema declaring a field `janus` sets, and a user type named
  like a method.
- A flow a type cannot run is **absent from its type**: a user type with no
  e-mail has no `resetPassword`, rather than one that throws.
- A partially implemented store is a compile error naming the missing method,
  with the runtime check as a net for JavaScript callers.
- Error codes are a union of literals, so a `switch` over them is exhaustive and
  adding a code breaks the compilation of callers that exhaust it.
- **No `any` in the public surface** — `noExplicitAny` is *not* disabled in
  `biome.json`, unlike nxgt-data — and `noUncheckedIndexedAccess` is on.
- **`exactOptionalPropertyTypes` is on** in `packages/janus`. Without it,
  `{ active: undefined }` is a valid `UserPatch`, and a naive adapter writes
  it as an erasure — the Kratos `PUT` trap, arriving through the type system.
  The reference store still treats a key present as `undefined` as absent, for
  JavaScript callers.
