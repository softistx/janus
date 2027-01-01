# Imports, generated code and plugins/

**Imports carry no extension in the sources**: `from './engine'`, not
`'./engine.js'`. Every tsconfig here resolves as a bundler does, and Bun runs
the specs the same way. **What is published resolves under `bundler` and under
`nodenext`** (#1248): Bun writes each `.d.ts` with the `.js` Node's ESM
resolution needs on a relative import, `build.ts` fails on one without it, and
`verify:artifacts` type-checks every subpath from a fresh consumer under both,
with `skipLibCheck` off. A dependency whose own declarations still import
without an extension is named there apart from ours, and does not fail it.

**Generated code goes in a `generated/` folder**, never behind a suffix such as
`.generated.ts` or `.gen.ts`. `@softistx/janus-mail` is the first package that
generates code: `src/generated/mail.ts`, `src/generated/locales.ts`,
`src/generated/codes-left.ts` and `src/generated/system-subjects.ts`, written by its build, and `biome.json`'s `files.includes` has `!**/generated` beside
`!**/dist`. The output is **committed**, so a package type-checks without
running its generator — except `src/generated/inline-mails.ts` (the e-mails as
strings, about 380 KB, gitignored), a declared divergence: too large to commit,
so CI and the release build it before type-checking, and a fresh checkout runs
`bun run build` in `packages/janus-mail` first; CI rebuilds it and diffs `packages/*/src/generated`
against the commit right after the build, so a stale committed copy fails
there. Since `@softistx/mail-i18n` 0.2.0, the header it writes into
`generated/mail.ts` says *never committed: git-ignore it* — its advice to an
application. This repository commits the file anyway, as a declared
divergence: the rule here is the one above, and the header is not edited,
since the file is the generator's. The folder says
what is generated from the tree alone, one path excludes all of it from a
review or a lint, and the file keeps the name its content deserves, so the
import reads `./generated/mail` like any other module.

**`plugins/` is not a package folder.** `plugins/nxgt-janus/` is this
repository's app-facing plugin (`plugin.md`). The repository is not a marketplace: the
softistx/plugins catalogue lists the plugin through a `git-subdir` source. Its
generator and spec are `scripts/plugin-index.ts` and
`scripts/plugin-manifests.spec.ts`; `bun test ./scripts/` runs the spec.
