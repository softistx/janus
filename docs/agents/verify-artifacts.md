# verify:artifacts and the script specs

`verify:artifacts` is the one that matters most here: it loads **every**
declared subpath and proves `JanusError` is defined once. That is the check that
catches `splitting: false`, and it runs from the first commit. Its stages, in
order, stopping at the first that fails: a missing `dist/`, or one older than
its `src/`; then
the packed tarballs, whose problems are reported together — a license other
than MIT or no `LICENSE`, a `files` entry the tarball does not hold, **test
code** (a `*.spec.*`, a `*.test.*`, a snapshot or a `<subject>.fixtures.*`,
named as `<package>: the tarball ships test code: dist/x.fixtures.d.ts`), an
`.aot.ts` of Bun's, a
`link:`, `file:` or unresolved `workspace:` a consumer installs, a package that lists itself, a sibling
pinned exactly or a range other than the one its spec produces, a required peer on no
registry, and a package whose `publishConfig` is not `{ registry:
"https://registry.npmjs.org/", access: "public" }`; then an install that fails, a subpath that does not load, a class
defined twice, an import in a built file that the manifest does not declare,
an import whose types do not reach a consumer, and a bin that does not run. The import check reads each package's built `.js`
through Bun's own scanner and its `.d.ts` through `declarations.ts` (a
declaration file's imports are type-only, which Bun's scanner drops), and
fails `<package>: dist/<file> imports "<specifier>"` for a package named in
none of `dependencies`, `peerDependencies` and `optionalDependencies`: the
install holds every sibling side by side, so an import of one a package lists
only as a devDependency would load there and fail for a consumer who installs
that package alone. Only literal specifiers are read, and a bin's `#!` line is
skipped first, since the scanner refuses it. A file it cannot scan fails with
`<package>: <file> could not be scanned: <message>`. A `fixtures.*` with no dotted
prefix, as in `conformance/`, ships on purpose and passes.

An install that exits 0 but leaves a package without a `package.json` naming
it is installed again once, with a cache of its own in the work directory,
after a warning: Bun keys a local tarball in its global cache by the tarball's
hash, so a cache entry cut short (the self-hosted runner rebooted mid-install
on 2026-11-06 and left empty `package.json` files) broke every later run of
the packages that had not changed, until `bun pm cache rm`.

Then it reads each `.d.ts` import's types (`types.ts`, with `resolve-types.ts`): every package a built declaration file names must resolve types for a consumer, either its own or an `@types` package (`@scope/x` → `@types/scope__x`) in `dependencies`, `peerDependencies` or `optionalDependencies`, found in the install by Node's lookup (`<package>: dist/<file> imports "<specifier>", which ships no types, and @types/<name> is not declared`). Its own types are read for the import's subpath, close to how tsc under `bundler`, Bun's resolution, reads them, not by tsc itself: with `exports`, only that subpath's entry counts (the exact key, then the longest `*` pattern, the longer key at a tie), and in it only the conditions tsc matches there (`import`, `types`, `types@…` and `default`, in order, stopping at a `null`), never `node`, which only `node16` adds, nor `require` or `browser`. A target passes as a declaration file or TypeScript source that is there, or with a declaration file beside it (`.d.mts` beside `.mjs`). yargs 18 types `./browser` alone, so `yargs` itself fails. Without `exports`, `types`, `typings`, `main` or an `index.d.ts`, an extensionless path read as `<path>.d.ts` or `<path>/index.d.ts`; a `typesVersions` there counts as typed unresolved, since its ranges match the consumer's TypeScript. An `@types` left in `devDependencies` passes everything else, since the workspace installs it, and gives a consumer TS7016, or a silent `any` under `skipLibCheck`: nxgt-core's `@nxgt/shared` shipped that with `nodemailer` (softistx/nxgt-core#194). The runtime's own (`bun`, `bun:*`, Node's built-ins, `/// <reference types="node" />`) is exempt: every package here targets Bun and lists `@types/bun` as a devDependency only, as in all five repositories, so the consumer's own `@types/bun` or `@types/node` supplies them, and an `@types/node` dependency would pin one on every consumer. A package the install does not hold (an optional peer on no registry) is printed as `skip`, not failed. Like `imports.ts`, it reads `.d.ts` files only, not a `.d.mts` or `.d.cts` a build emits.

Then it emits the declarations of each package's `test/declarations/*.ts`
against the install, under a consumer's strict settings with this
repository's `@types/bun` (`emit.ts`, from a sibling repository, #87). An exported value whose inferred type holds a type the
entry does not export fails there with TS2883 ("cannot be named without a
reference to …"), and nowhere else: inside the workspace a package resolves
to its own folder through a symlink, so tsc names the type by a relative
path, even with the declaration build on. The probe installs `typescript` at the root's `devDependencies` range
(`workspaceTypeScript` in `install.ts`, ported from nxgt-core), so the emit
runs TypeScript 7 in the `ci` job (when packages are selected), the `full` job and publish.yml, and in "Newest peers", whose rewrite to `^7.0.0` no longer changes it; the install prints `typescript <version>`. `janus-hono`'s fixture is an app
made of every middleware — `session`, `provide`, `fresh`, `permission` with
`byParam`, `sendSession`, `signOut`, `deviceOf`, `janusErrors` — and the same
routes through `bindJanus`, `j.provide()` included. A middleware or builder whose type ends up in an
app's gets a case there. The folder is typechecked with its package and
never built or shipped.

Last, it type-checks every subpath from a second consumer of its own
(`consumer-types.ts`), installed with `@types/bun` outside the workspace,
under `nodenext` and under `bundler`, `skipLibCheck` off: any error in a file
of ours fails. An error in a dependency's declarations is printed under its
name and passes, as does a member missing from a dependency whose
extensionless re-exports hide it under `nodenext` (at #1248, `@softistx/mail`
and `@softistx/telemetry`; `drizzle-orm`'s own declarations fail under both).
After a release, `bun run check:published-types [name@version …]` runs the
same check on what npm serves.

`scripts/verify-artifacts.ts` only runs those stages; each lives in
`scripts/artifacts/`, one module per responsibility, with a spec beside each
pure one (`packages.ts` reads the workspace, `tarball.ts` a tarball's entries,
`manifest.ts` its dependency fields, `siblings.ts` its sibling ranges against the workspace's `workspace:` specs, `registry.ts` asks npm, then `stale.ts`,
`classes.ts`, `install.ts`, `load.ts`, `imports.ts` with `declarations.ts`, `types.ts` with `resolve-types.ts`, `emit.ts`, `consumer-types.ts`). The split was made here to keep every
file under 250 lines, and the three other copies have since followed it; the
skeleton's row in `duplication.md` says where they still differ.

The scripts have specs of their own, run by the root `test` through
`bun test ./scripts/`. The leading `./` matters: a bare
`bun test scripts` is a substring filter, and on 2026-09-28 it ran 166 tests
across 23 files, `janus-mail`'s two `scripts/*.spec.ts` included a second time.
`scripts/artifacts/*.spec.ts` covers the pure checks. Among them is the
one-class-per-entry scan, proven against a real `Bun.build` both with and
without `splitting`. `scripts/publish.spec.ts` covers the publish order and the skipping of a
`private` package; `scripts/publish-package.spec.ts` covers `publishPackage`
(npmjs refusing, the version already there), the tag rules, a
registry that cannot be asked and the skipping of a dependent of a failed
package; the `scripts/publish-registries.*.spec.ts` files cover the registries'
answers, the manifest swap and its restore with the signal cleanup, and
the throwaway bunfig, one file per behaviour around a shared
`publish-registries.fixtures.ts`. The first run of those specs found that
`newestMtime` threw `ENOENT` on a missing `dist/`, where it should have
reported the package as unbuilt. `scripts/check-changesets.spec.ts` covers the
changeset check — read with `@changesets/parse`, the parser `changeset version`
uses, so a shape it accepts is never let through unread.
`scripts/check-nxgt-versions.spec.ts` covers which devDependencies are
tracked, what counts as behind, a registry that fails or answers no version,
and the reading of this repository's own
`bun.lock`. `scripts/peer-floor/*.spec.ts` cover the floor script's argument
parsing, the tarball's integrity check and the floor's own ranges against the
peers staged beside it, and `*.unscoped.spec.ts` beside them an unscoped name:
the names parsing accepts and the malformed ones it refuses, the registry
document and tarball the download asks for, and a tarball it refuses for its
integrity. `scripts/run-on-peer-floor.spec.ts` runs it on a scratch store laid
out as Bun's isolated install (`run-on-peer-floor.fixtures.ts`), and holds
that the links and the temporary directory are put back after a success, a
failed stage, a failed download and a SIGTERM, and that a stale link is
refused; `run-on-peer-floor.unscoped.spec.ts` runs the same store with an
unscoped peer, whose locked copy sits beside its siblings rather than under a
scope and is not linked over the floor, and holds that a success and a failed
stage put everything back and that a missing unscoped link is refused.
`scripts/floor-project/*.spec.ts` cover the scratch project's argument
parsing (`--single` on a name that is no floor, a floor named twice, a
package that is not one directory), its manifest — what is packed, what is
carried at the workspace's version, a floor outside the peer range or not a
peer — the copies a hoisted tree holds and what a directory resolves, and
the copy of the package and the versions carried from the workspace, a name
that does not resolve refused with *run bun install*;
`scripts/run-in-floor-project.spec.ts` runs it on a scratch workspace
(`run-in-floor-project.fixtures.ts`) with the pack and the install stubbed,
and holds that the command runs in the copy on the floor and the project is
removed after a success, a second copy of a `--single` floor, a packed
package resolving another version, a packed package that does not load and
a SIGTERM. Both floor scripts forward SIGINT and SIGTERM through
`scripts/peer-floor/forward.ts`, whose spec holds that a signal arriving
before the command answers `128 + <signal>` without running it.
