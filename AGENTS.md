# AGENTS.md

This file holds what every task needs. The rest is in `docs/agents/`, one file
per topic (table at the end): read the file a row names before the work it
covers.

`janus` is an **embeddable, typed alternative to the Ory suite**: a library
the application runs in its own process, whose persistence is a port the
developer may implement, with official adapters for the databases this
organisation already runs. Two modules — users first (`janus()`: sign-up,
sign-in, sessions, e-mail verification, password reset, several kinds of user
in one instance), permissions second: embedded relationship-based access
control on Zanzibar's data model without its infrastructure, plus relations
read from the application's own data and conditions written in TypeScript.

The surface is **flow-shaped and deliberately not Kratos's**: `user.email`, not
`identity.traits.email`; `auth.signIn(...)`, not a credential identifier
derived from a schema annotation. Kratos is what this replaces, not the model
to follow.

It is **published under `@softistx` to registry.npmjs.org only** (owner,
2026-11-19: no npm.softistx.com or GitHub Packages publish, no dual publishing; every package is public on npmjs, owner, 2026-12-01),
through CI's `publish.yml`. The parc will be its first user, not its audience. Two things follow from that and they are the
reason most of this file exists: a published entry point is a promise, and
**type safety is the selling point**, which means it has to be measured rather
than claimed.

Read this file, then the README of the package you touch —
`packages/<name>/README.md`, starting with `packages/janus/README.md`.

## Layout

Sixteen publishable packages under `packages/`: the core `@softistx/janus`
(entry points `.`, `./permissions`, `./testing`, `./conformance`) and the
adapters and integrations that peer it. `plugins/nxgt-janus/` is the
app-facing Claude Code plugin; `scripts/` holds the repository scripts. Detail:
`docs/agents/layout.md`.

## Layering

- An adapter or integration takes the core as a **required peer**, and the
  library it wraps as a peer by range.
- Adapters and integrations throw the core's error classes and define none; an
  add-on with a protocol of its own is the stated exception.
- `.` and `./permissions` load none of each other's code.
- Code is not factored across packages: a copy is recorded in
  `docs/agents/duplication.md`, and a change is made in every copy.

## The invariant

**An absence is `null`. A failure throws.** A method of a port that can find
nothing answers `null`, `false` or an empty page; a refused connection, a
timeout or an adapter bug throws, and is never caught into `null`.

## Rules every change follows

- Everything is `camelCase`; SQL identifiers are the stated exception.
- A message reports a shape, never a value, and never holds a URI.
- `process.emitWarning` is the only logging channel.
- No `any` in the public surface; type safety is measured, not claimed.
- Imports carry no extension. `*.spec.ts` sit next to the code in `src/`.
- A pull request is merged with a merge commit, never squashed or rebased.

## Commands

```sh
REDISMS_DISABLE_POSTINSTALL=1 bun install
bun run fix              # biome and the casing rule
bun run build            # before typecheck: siblings resolve through dist/
bun run typecheck        # bun check, test/types/ included
bun run test             # or one package's `bun run test`
bun run lint             # biome lint and the floating-promise rule
bun run verify:artifacts # on the tarball actually packed
bun run changeset:private
bun run plugins:index    # after a package or a page of its docs/ changed
```

## Traps

- A stale `dist/` hides type errors that a fresh checkout reports.
- At the root, `bun check` runs the built-in type checker only because Biome's
  script is named `fix`: keep that name.
- `bun test ./scripts/` needs its `./`: `bun test scripts` is a substring filter.
- Settle an expected rejection where it is created, with `.then(ok, ko)`.
- A changed `package.json` is committed with its `bun.lock`.

## Releasing

- Changesets. A private package gets none before the commit that makes it
  publishable.
- Publishing goes to registry.npmjs.org only, in CI (`publish.yml`);
  `release.yml` only opens the Version PR.
- A PR that changes a public surface (API, export, peer, error, trap) updates
  the package's docs and `plugins/nxgt-janus` in the same PR.

## You touch X, read Y

| You touch | Read in `docs/agents/` |
| --- | --- |
| persistence, the port, a divergence from nxgt-data | `why-a-port.md` |
| a dependency, a peer range, a `mongodb` major, a floor | `peers.md` |
| an error class or code, a thrown message, a warning, a factory's verb | `errors.md` |
| a port method, an adapter, a field, option or column name | `invariant-and-casing.md` |
| a public type, a type test, a type count | `type-safety.md` |
| a package, an entry point or subpath, a README, a word in the docs | `layout.md` |
| imports, generated code, the `plugins/` folder | `conventions.md` |
| `plugins/nxgt-janus`, or a public surface it describes | `plugin.md` |
| `janus-mail`, Maizzle, the e-mails | `mail.md` |
| a changeset, `scripts/publish*`, a release, a new or private package | `releasing.md` |
| `.github/`, a runner, the CI selection, the nightly jobs | `ci.md` |
| a class or symbol shared across packages, `build.ts` splitting | `packaging-risk.md` |
| code that exists in two packages or repositories | `duplication.md` |
| any spec or type test, a floor suite, the newest peers | `tests.md` |
| the order of the checks, `bun check`, `bun.lock`, the install | `verifying.md` |
| `scripts/` and their specs, a `verify:artifacts` failure | `verify-artifacts.md` |
| a commit message or PR title | `commits.md` |
