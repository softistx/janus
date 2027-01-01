# Peers, floors and new releases

**An adapter or integration reaches the library it wraps as a peer too, by
range.** Every package here that wraps one of nxgt-data's packages peers it —
`@softistx/mongo` in `janus-mongo`, `@softistx/redis` in `janus-redis` and
`janus-webhooks-redis`, `@softistx/drizzle` in `janus-drizzle`, all three in
`janus-kit`, `@softistx/mail` in `janus-mail` — and so does the driver beneath it
(`mongodb`, `drizzle-orm`). The
application already opened its connection with that library, and the package
must wrap *that* connection, not install a second copy beside it. A sibling
the kit wires internally is the one exception, by design: `@softistx/janus-redis`
is a dependency of `janus-kit`, since the application never imports it —
while the libraries beneath it stay peers. For a
wrapped nxgt `0.x` library — nxgt-data's packages, and `@softistx/telemetry` from
nxgt-telemetry — the range is `>=<floor> <1`: `>=0.30.1 <1`, `>=0.14.0 <1`,
`>=0.8.0 <1`, and `>=0.3.0 <1` for `@softistx/telemetry` in the integration
`janus-telemetry`. A caret on a `0.x` version admits a single minor
(`^0.4.2` stops at `0.5.0`), and every minor upstream would then force a
release here. The same package sits in `devDependencies`, and `bun.lock` holds
the version the pull request job's specs run on — npm's `latest` when the lock was last
refreshed: `@softistx/redis` 0.19.0 (lock refreshed 2026-11-12) and `@softistx/mongo` 0.28.0, and on 2026-11-05
`@softistx/drizzle` 0.8.0 and `@softistx/telemetry` 0.3.0 — the first three peer
`typescript` `^6.0.3 || ^7.0.0`; `@softistx/telemetry` 0.3.0 may still peer
`^6.0.3`. The test servers stay this repository's own `test/server.ts`, not
`@softistx/redis/testing` (since 0.8.0): the floors job runs the same specs on
`@softistx/redis` 0.14.0, which has no such subpath. The newest end of each range is the `Newest
peers` job's, below. Every floor sits below the lock and is tested in CI by
the nightly workflow, on the floor's tarball from its registry (registry.npmjs.org for every scope, no token), outside the lock
(`scripts/run-on-peer-floor.ts`), each suite with its typecheck: for
`@softistx/mongo`, the `Oldest driver` job's step *Run the mongo specs and
typecheck on @softistx/mongo 0.30.1* (the four packages that peer it, on driver
7.0.0, since no version below 0.36.0 accepts the driver 8 the lock holds), and
for the others the `floors` job's
`@softistx/redis` 0.14.0, `@softistx/drizzle` 0.8.0 and `@softistx/telemetry` 0.3.0 steps,
each with the adapters that peer it and the kit's whole suite.
`@softistx/mail`, from
nxgt-mail, peers `janus-mail` at `>=1.5.0 <2` — 1.1.0 was the first version with
`createMailRenderer({ files })` and the exported `MANIFEST_FORMAT` (raised to 1.3.0 with the mail-* build packages) — and the
specs run on 1.6.1 from the lock (the floor, 1.5.0, runs in the nightly),
with `@softistx/mail-i18n` 1.3.2 (whose `@softistx/i18n-vue` is ^0.5.1), `@softistx/mail-ui`
1.5.3, `@softistx/mail-config` 1.2.3 and `@softistx/mail-presets` 1.8.4 (whose
`confirm-action` is the step-up's e-mail, `stepUp`, and `confirm-new-email`
the new address's, `changeEmail`; the manifest is format 2, and the presets render the send's run-time `preheader`, so no code rewrites the rendered e-mail), building `mails/` — whose
HTML follows dark mode since `@softistx/mail-ui` 0.4.0, with a dark primary of its
own (`color-primary-dark`) since 0.5.0, a dark muted (`color-muted-dark`,
the sign-in code's box) since 0.6.0, and since 0.7.0 a dark muted text
(`color-muted-foreground-dark`) that the code and every muted text on a
flipping ground follow, so the two are set as a pair, and since 1.0.0 a dark
info (`color-info-dark`), the link under the button, set as a pair with a
darker light `color-info` since no one blue reads 4.5:1 on both cards (the
manifest is still format 1). `@softistx/mail-presets` 1.0.0 added
`recovery-code-used`, whose count the build cannot pluralise: its sentence
is a message no template reads, `recovery-code-used.codes-left`, which
`janus-mail/scripts/codes-left.ts` parses at the build into
`src/generated/codes-left.ts`, and `src/codes-left.ts` formats at send
time — held equal to `@softistx/mail-i18n`'s `createTranslator` by a spec, since
`createTranslator` is build-only here. The `mails/`
text parts have paragraph breaks since `@softistx/mail-config` 0.2.0, and keep
each paragraph on one line since 0.2.1, and each row of `new-sign-in`'s
summary on one line — `Device Firefox on macOS` — since 1.0.2 (specs in
`render.spec.ts` hold both, and allow an address on its own line after its
sentence's colon, which upstream keeps by design),
so `mail/maizzle.config.ts` sets no `plaintext` of its own. Since
`@softistx/mail-presets` 0.3.0 the presets' message keys are kebab-case
(`presets.link-expires`, `verify-email.*`); `@softistx/mail-i18n` 0.4.0 accepts a
camelCase or a kebab-case key, so an override under an old camelCase key is
a key of its own that no preset reads. Measured by hand on `@softistx/mail-i18n`
0.5.0: in both `en` and `fr` it is ignored without an error; in `en` alone the
build refuses it as `missing — en, the fallback locale, has it`;
in `fr` alone as `not a key of en, the fallback locale`. Nothing here
names a key — `mail/locales/*.json` are `{}` — so the move built `mails/` byte
for byte as before. An override added to a catalogue must use the presets'
kebab-case key. The floor, 1.5.0, is tested in CI, step *Run janus-mail on
@softistx/mail 1.5.0* of the nightly `floors` job: the `janus-mail` suite and its
typecheck, rendering the `mails/` this build wrote, on the floor's tarball
from registry.npmjs.org, outside the lock — so every lock bump meets the floor as well as
the latest. The `mails/` build reads the same under every `@softistx/mail` in
the range, and **the build checks that it will**: a renderer reads every
manifest format up to its own, `@softistx/mail` 1.5.0 reads up to format 2, and
`scripts/build-mail.ts` fails unless the manifest's `formatVersion` is
`@softistx/mail-i18n`'s `MANIFEST_FORMAT` and at most `MANIFEST_FORMAT` of `@softistx/mail/renderer` (exported since 1.1.0; the
floor and the devDependency), 1. A new
format from `@softistx/mail-i18n` therefore fails the build here until the peer's
floor rises to an `@softistx/mail` that reads it
(`packages/janus-mail/docs/guide/building.md`).

**Both `mongodb` majors are measured.** The peer is `>=7.0.0 <9`: the lock and
`Newest peers` run driver 8, and the nightly
`Oldest driver` job, which overrides `mongodb` to 7.0.0, is driver 7's run. `@softistx/mongo` below 0.36.0 refuses driver 8, which
its own peer says, so our floor, 0.30.1 (the oldest version
registry.npmjs.org holds), runs in `Oldest driver` too.

**A new `@nxgt/*` or `@softistx/*` release is found by a schedule, not by memory.** A range
admits it the day it is published; the specs meet it only once the lock is
bumped. `bun run nxgt:outdated` (`scripts/check-nxgt-versions.ts`, spec'd in
`scripts/check-nxgt-versions.spec.ts`) lists every `@nxgt/*` and `@softistx/*` (both read from registry.npmjs.org, no token) devDependency
from outside this repository — the mail-* build packages included — whose
locked version is behind its registry's `latest`: exit 0 when all are current, 1 when
something is behind, 2 when the registry did not answer, which is never read
as "current". The `nxgt versions` workflow runs it every Monday and on
`workflow_dispatch`; something behind opens the issue *@nxgt/\* and @softistx/\* devDependencies behind latest*, or updates the one open, and fails the
run, and a later run with nothing behind closes it. The bump is then a pull
request like any other: the devDependency and `bun.lock` in one commit, the
suites that use it run, and the sentences above updated. A lock-bump pull request runs CI on every package
(`bun.lock` selects all), and before it merges it dispatches
`gh workflow run nightly.yml --ref <branch>` and reads the result, **floors
included**, since a new version upstream can break a floor as well as the
pinned servers. A peer floor moves only when the new version forces
it. A lock bump changes nothing published, so its changeset is an empty one
(`---` twice): `changeset status` still asks for one, since a `package.json`
changed.

Not Dependabot, though it has a `bun` ecosystem: its updater reads `bun.lock`
up to `lockfileVersion` 1 — `MAX_SUPPORTED_LOCKFILE_VERSION` in
dependabot-core's `bun/lib/dependabot/bun/bun_package_manager.rb`, with Bun
1.3.14 in its image, checked on 2026-09-27 — and this lock, written by Bun
1.4.2, is version 2. When Dependabot reads version 2, a `.github/dependabot.yml`
limited to `@nxgt/*` and grouped into one pull request can replace the
workflow; its pull requests would still need the `Changeset present` step to
pass.
