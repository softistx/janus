# CI and runners

**Every job picks its runner from the org variable `CI_RUNNER_LIBS`** (libraries;
applications read `CI_RUNNER_APPS`):
`runs-on: ${{ fromJSON(vars.CI_RUNNER_LIBS || '"ubuntu-latest"') }}`. Unset, jobs
run on GitHub-hosted `ubuntu-latest`. The value is JSON, so one form serves both
kinds of runner (quotes are required, a bare `ubuntu-latest` fails the run): a
string such as `"ubuntu-latest"`, or an array such as
`["self-hosted","Linux","X64","vps"]`. Escalation: GitHub-hosted until the
month's quota is used up (the Team plan includes 3000 minutes; the org used about
9000 in four days), then the vps runner `["self-hosted","Linux","X64","vps"]`; if vps saturates,
the session reports to the owner. The session flips the variable on a
usage alert at 100 %; the owner is warned at 80 %. A job needs nothing from its runner's environment, so Node 24 comes from
`setup-node` and the PostgreSQL the nightly specs use is started by the job
(`.github/actions/postgres`: `docker run` on a free loopback port, removed at
the end), not through `services:`; Docker is the one thing a nightly job needs.
**CI stays light** (owner, 2026-11-05): a pull request runs ONE job, `CI`
(`ci.yml`): Biome, the changeset-name check, build (every package, about 5 s),
the committed-generated-code check, type checking and tests. Type checking
and tests run only the packages the change touches and the workspace packages
that need them, transitively (`scripts/affected.ts --since=origin/<base>`,
spec beside it): a file outside `packages/` that can change any result
(`bun.lock`, root manifests, tsconfigs, `biome.json`, `build.ts`, `.github/`,
`scripts/`), or a path under `packages/` no package owns, selects them all;
docs, changesets and root notes select none. The Redis is compiled (and
cached) only when a selected package starts one. When `janus-drizzle` or
`janus-kit` is selected (all packages count) the job starts PostgreSQL 17 through
`.github/actions/postgres` and passes `JANUS_POSTGRES_URL`; otherwise their
specs run on PGlite. `verify:artifacts`, a guard rail every package
needs, runs in the job whenever at least one package is selected. The scripts' own
specs always run (under a second), and `Changeset present` last. The Bun
install cache is restored and saved by the setup action, keyed on `bun.lock`
(`save-cache: 'false'` for a job that installs outside the lock: newest-peers, floors).

`nightly.yml` (07:23 UTC on `develop`, plus `workflow_dispatch`) takes what the
pull request no longer runs: `full` (every package's tests on PostgreSQL 17,
`janus-drizzle` over node-postgres and postgres.js, and `verify:artifacts`),
`newest-peers`, `floors` and `oldest-driver` (the specs of the four packages
that peer `mongodb`, on 7.0.0 through a root override); a red night opens or
updates the issue *Nightly run failed*. A red nightly run is read, not required. `verify:artifacts`
also runs in `full` and before every publish (`publish.yml`). The check
name stays `CI` (branch protection on `develop`); `Floors` is no longer a PR
check.
