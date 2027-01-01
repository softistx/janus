# The inherited invariant and the casing rule

## The inherited invariant, and it is the backbone

`nxgt-ory/packages/ory-sdk/src/errors.ts:14-17`:

> *A caller that maps it to `null` or `false` has turned an outage into a silent
> lockout.*

In an HTTP SDK that invariant lives in one unwrapping function. **In an embedded
core there is no status code, so it moves into the contract of the port** and is
checked mechanically by the conformance suite. That move is the whole reason
`./conformance` is a published entry point rather than a documentation page.

It cost nine routes answering 500 instead of 503 in one consumer app, then six more in another, two days apart. It is not theoretical.

Stated as a rule an implementer can follow:

> **An absence is `null`. A failure throws.** Any method that can legitimately
> find nothing answers `null` (or `false`, or an empty page). Everything else —
> a refused connection, a timeout, a primary stepping down, a bug in the adapter
> — **throws**. Never write `try { … } catch { return null }` in an
> implementation of this port.

## No `snake_case`, anywhere

Ory is full of it — `expires_at`, `use_flow_id`, `subject_set`,
`redirect_browser_to`, `authenticator_assurance_level` — because its APIs are
read by clients generated in a dozen languages. Janus is a TypeScript library:
**everything is `camelCase`**, in record fields, in options, in errors, and in
any wire format that comes later.

Held by **Biome's `useNamingConvention`** — not by review, which does not hold
this kind of rule over time. `biome.json` names type properties, type methods,
class properties and class methods explicitly; enabling the rule at all also
brings its default `camelCase` convention for **object literal properties**,
which is how `{ subject_set: … }` is caught in a file that declares no type at
all. That is wider than what is written down, and wanted.

One exemption, in `overrides`: **`**/test/types/**`**. That directory's job is to
hold shapes that must be refused, so a `subject_set` key there is the point of
the line rather than a mistake. It cannot be suppressed locally instead — Biome
requires its suppression comment to be the last comment before the line, and so
does TypeScript's `@ts-expect-error`, and the two cannot both be last.

A second override, **`scripts/close-released-issues*.ts`**, is not ours to
rename: those four files are byte copies of nxgt-core's, and their environment
names (`GH_TOKEN`) are the platform's. `duplication.md` says why.

A third override covers **the OAuth wire keys** in `packages/janus-oauth`
(`access_token`, `error_description`, `redirect_uri`, …): RFC 6749 names them,
and an OAuth client reads them as written. It is limited to the files that
build or read a request or an answer, and their specs. Every record and option
stays `camelCase`.

A fourth override covers **the wire names of `packages/janus-social`**
(`authorization_endpoint`, `code_challenge`, `avatar_url`, …): the OAuth and
OpenID Connect parameters, the metadata and GitHub's answers are read and
written as their specifications spell them. It lists the files that build a
request or read an answer, and their specs. Every option and record stays
`camelCase`.

Two places where the temptation will be strong:

- **Permission tuples.** Zanzibar's words stay — `object`, `relation`,
  `subject` — because each is a single word and they are the terms of the
  domain. Subjects are **typed** (`{ type, id }`, and `{ type, id, relation }`
  for a subject set; decided 2026-09-24), so Keto's `namespace` became `type`,
  the word a user already carries, and `subject_set` has no equivalent to
  misspell. The notation (`record:r1#viewer@team:t1#member`) is Zanzibar's, and
  is not `snake_case`.
- **Emitting a Kratos document** would have required `ory.sh/kratos`'s
  `snake_case` vocabulary. It is not in v1, and if it ever returns it lives in a
  separate package whose job is to speak somebody else's language.

**The error codes are `SCREAMING_SNAKE` and that is not an exception**: they are
data values, not API identifiers — the same shape `code` has in `@softistx/mongo`
and `@softistx/redis`. Every *key* is `camelCase`.

**The mail catalogues are not an exception either**: a message key in
`packages/janus-mail/mail/locales/*.json` is `@softistx/mail-presets`' own name
(`presets.link-expires`, kebab-case since presets 0.3.0), and so is a
template's file name (`verify-email`). They are upstream's names, read by the
Maizzle build, never a field, an option or a wire format of this package —
and JSON, out of Biome's reach.

**SQL identifiers are `snake_case`, and that is the one exception** (decided
2026-09-25, `@softistx/janus-drizzle`). A table or column name is PostgreSQL's
vocabulary, not Janus's: its catalog and `@softistx/drizzle`'s `timestamps()` are
`snake_case`, and a camelCase column must be quoted in every query written by
hand — `"createdAt"` — or PostgreSQL folds it to `createdat`. The names live
only in the `pgTable` definitions' string arguments; the Drizzle keys, and
every record a store answers, are camelCase.
