# Verifying

## Verifying

```sh
REDISMS_DISABLE_POSTINSTALL=1 bun install   # see below
bun run fix          # biome, and the naming convention that holds the casing rule
bun run build        # before typecheck: siblings resolve through their dist/
bun run typecheck    # includes test/types/, which is the type-safety measurement
bun run test
bun run verify:artifacts   # on the tarball actually packed
bun run changeset:private  # no changeset names a private or unknown package
```

**`build` comes before `typecheck`.** Every package's `exports` points at
`./dist/*`, so a package that imports a sibling — every adapter imports
`@softistx/janus` — reads the sibling's *emitted declarations*. In a fresh checkout
there are none: measured on 2026-09-27, `bun run typecheck` with no `dist/`
fails in eight packages of nine, 322 errors starting with `TS2307: Cannot find
module '@softistx/janus'`. A working tree with a stale `dist/` hides this, and
`ci.yml` builds first for the same reason. Pointing `paths` at the sibling's
sources would make it pass unbuilt, and would stop measuring what a consumer
compiles against — the declarations — so the order stays instead.

**`typecheck` runs Bun's own `bun check`, not `tsc`** (owner rule, 2026-11-05).
It reports the same errors as `tsc` on every project here, `TS2578` for an
unused `@ts-expect-error` included, in about a tenth of the time, and emits
nothing. The declarations come from `build.ts`: `Bun.build({ dts: true })`
(#1248), with the same built-in TypeScript, so PR CI, local runs and the build
agree. The repository's `typescript` (7.1.x) runs `bun run typecheck:tsc`
(`tsc --noEmit` in every package and in `scripts/`) and the consumer checks of
`verify:artifacts`. Bun writes no declaration map, and its experimental
`.aot.ts` outputs are removed from `dist/`. TypeScript 6, the oldest a
consumer may use, is covered on the sources by `bun check`: the floor job
carries the lock's `typescript`, so 7, and the `typescript-6` alias in
`packages/janus` only feeds the two specs that need the compiler API.
`typescript` stays a devDependency for editors and
tsconfig. `janus-mail`'s `vue-tsc` devDependency is never run; it would need
TypeScript 6, because Volar needs the JS API that TypeScript 7 lacks. At the root,
`bun check` would run a `check` script instead of the built-in, so Biome's
script is named `fix` (`bun run fix`).

**`bun run lint` is Biome's rules and `lint:promises`**, Bun's
`no-floating-promises` over every file but the compile-only `test/types/`; CI
runs it after the build, since siblings' types come from their `dist/`.

**`bun.lock` is committed, and CI installs with `bun i --frozen-lockfile`**,
which fails rather than rewrite a lockfile that disagrees with the manifests.
So a change to a `package.json` lands with the `bun.lock` that `bun install`
wrote for it, in the same commit. Bun is pinned — `packageManager: bun@1.5.0`,
and the same version in `.github/actions/setup` — because the lockfile's format
is Bun's. `changeset:version` runs `bun install --lockfile-only` after the bump
for a reason of its own: `workspace:^` is published as the version read from
`bun.lock`, and a stale one publishes a range that is not the one the spec produces,
which `verify:artifacts` refuses — even one stale within a minor, which still
satisfies the range and would let a consumer keep the older sibling.

**The sibling check is an exact sibling range: each packed sibling range must be exactly what its `workspace:` spec produces beside the sibling's version in the workspace (`workspace:^` → `^<version>`, `workspace:~` → `~<version>`, `workspace:*` → `<version>`), and a `workspace:` left in a packed field is refused. `siblings.ts` reads each source `package.json` for the spec. It is exact rather than `Bun.semver.satisfies`: a lock stale within one minor packs `^0.19.0` beside 0.19.1, which satisfies it and lets a consumer keep 0.19.0, and `satisfies` answers `true` for `garbage!!`, `latest` and `''`. A sibling written as a plain range still has to let in the version beside it.**

**`REDISMS_DISABLE_POSTINSTALL=1` skips a Redis nothing uses.**
`redis-memory-server` is on Bun's default trusted list, so its postinstall runs
and compiles the latest Redis from source into `node_modules/.cache` — minutes
of CPU, measured at 227 s against 31 s for a cold install. The specs never run
that binary: `test/server.ts` builds the pinned one into `.cache/redis` on
first use. The setup action sets the variable; a plain `bun install` still
works, only slower.
