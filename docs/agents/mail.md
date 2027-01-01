# janus-mail

### Maizzle runs at our build, never at the consumer's

`@softistx/janus-mail` ships e-mails built with Maizzle, and the consumer installs
no Maizzle, no Vue and no Tailwind: they are **devDependencies**, with the
build-only `@softistx/mail-config`, `@softistx/mail-i18n`, `@softistx/mail-ui` and
`@softistx/mail-presets` — and `@formatjs/icu-messageformat-parser`, pinned to
the version `@softistx/mail-i18n` depends on, which parses the codes-left
plural. `@maizzle/framework` and `@maizzle/tailwindcss` are
pinned exact and **direct** — under Bun's isolated install, a Tailwind that is
only another package's dependency fails silently, and the build succeeds with
no styles. The Maizzle project is `packages/janus-mail/mail/`; the package's
`build` runs `scripts/build-mail.ts` (Maizzle, then checks that the manifest's format is one
`@softistx/mail` 1.5.0 reads and that exactly the
twenty e-mails were built, then writes the generated files) before `../../build.ts`. No `postinstall`: nothing
runs in a consumer's install. The run-time side is `@softistx/mail`'s renderer,
a peer. The `maizzle` bin runs on the `node` on the `PATH`, even under
`bun run`, and Maizzle 6.1.7 needs Node `^22.22.3`, `^24.15.0` or `>=26`
(`postcss-merge-longhand` 9 calls `Set.prototype.difference`): under Node 20
the mail build fails, while sending stays on Node 20 or later.

**The built e-mails are inlined in the JavaScript, never found by path.** A
path from `import.meta.url` breaks once an application bundles the package, so
`scripts/build-mail.ts` writes every file of `packages/janus-mail/mails/`
(gitignored, not in `files`) into `src/generated/inline-mails.ts`, which
`src/mails.ts` imports. The first render passes them to `@softistx/mail`'s renderer
as `createMailRenderer({ files })`, from memory. The package's
`bundled.spec.ts` bundles an entry with `bun build` and runs it; the artifact
spec renders from `dist/` alone.
