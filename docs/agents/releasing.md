# Publishing and new packages

**Installs and publishes both use registry.npmjs.org** (owner, 2026-11-19): the
`@softistx` packages are public there, so the repository has no `bunfig.toml`,
no registry token and no committed `.npmrc`; `bun.lock` names no other
registry. Every package's `publishConfig` names registry.npmjs.org.

**Publishing goes to registry.npmjs.org only** (owner, 2026-11-19), in CI only
(`.github/workflows/publish.yml`: a tag `v*` or `<pkg>@<x.y.z>`, a release or a
manual dispatch; the org secret `NPM_TOKEN`, no `environment:`; the commit must
be on `develop`). `release.yml` only opens the Version PR. **The release
recipe**: merge the Version PR, then from an up-to-date `develop` run
`bunx changeset tag && git push --follow-tags`, then
`gh workflow run publish.yml --ref develop`: GitHub creates no push event when
more than three tags are pushed at once, so the dispatch is what starts the
run. It is idempotent (versions already on npmjs are skipped). Every run of one
commit shares the sha concurrency group, so one publishes and at most one waits:
a newer run replaces the waiting one, which shows as `cancelled` with no job, and
that loses nothing, since each run publishes everything of the commit. Every package's
`publishConfig` is `{ registry: "https://registry.npmjs.org/", access: "public" }`.
`scripts/publish.ts` publishes each unpublished version in dependency order,
asking npmjs and skipping a version it already holds (`scripts/publish-registries.ts`,
spec'd beside it), so a re-run resumes. A publish npmjs refuses because it
already published that exact version is a skip too, not a failure. One it
refuses as staged is a skip only once npmjs shows the version (waited for, 5
minutes at most), and fails the run otherwise. A transient npmjs failure ("Failed to save
packument", a 5xx or 429, a dropped connection) is retried, 3 attempts in all with
waits of 10 s and 30 s, the registry asked again before each retry and once after
the last (`scripts/publish-retry.ts`, mirrored from nxgt-data #461); a 401, 403,
404 or 409 is never retried. Each `bun publish` gets a throwaway
bunfig through `--config` holding `$NPM_TOKEN`, so the publish token is never
written to the repository or `~/.npmrc`. Check each version
after a publish (`npm view @softistx/<pkg>@<v>`). `scripts/publish.ts` never
builds: run `bun run build` first, and a package whose `package.json` points to a
file that is not on disk fails instead of publishing
(`scripts/publish-entry-points.ts`). The install error and its causes are in
`packages/janus/docs/troubleshooting.md`.

### A new package starts private, and the flag is how

Until v0.1 every package here carried **`"private": true`**, and a new package
still starts with it. The `Release` workflow fires on every push to `develop`
and publishes anything whose version is not on the registry — `0.0.0` is not —
so the very first push tried to publish `@softistx/janus@0.0.0` and failed on the
token. The token was not the problem; the missing guard was.

Once a run publishes, its `close-issues` job closes the issues that release
fixed (label `released`, then a "Fixed in <pkg>@<ver>" comment). It runs apart
from the job holding the publish token, with `issues: write` alone, and never
turns the release red (`continue-on-error`).

`scripts/publish.ts` skips a private package. **`scripts/verify-artifacts.ts` does
not** — it globs `packages/*/package.json` regardless of the flag, so the
subpath-loading and one-class-per-entry checks keep running on every push, which
is the whole point of having them from commit 1.

Removing `"private"` is what makes a package publishable. It is a deliberate
commit of its own, with the changeset that versions it, and not something to do
while fixing something else. `@softistx/janus` and `@softistx/janus-mongo` lost it
together, for v0.1, when the repository went public; every package since has
lost it the same way, `@softistx/janus-graphql` last.

**A private package never gets a changeset before that commit.** `changeset
version` would consume it and `publish.ts` skip the package, keeping the
release in version mode (#51 → #53). `bun run changeset:private`
(`scripts/check-changesets.ts`, run by CI) refuses a changeset naming a private
package or one that does not exist, and a changeset whose front matter
changesets cannot read. The check is janus-only for now: nxgt-data, nxgt-http
and nxgt-core hold no private package, so their copies of the skeleton owe
nothing.
