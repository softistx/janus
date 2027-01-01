# Tests

## Tests

- `*.spec.ts` colocated in `src/`. `test/` holds cross-subject helpers only.
- **A spec split by behaviour becomes siblings**, `<subject>.<behaviour>.spec.ts`
  next to the module it tests (`engine.keto.spec.ts`,
  `list.pagination.spec.ts`), and each case keeps its describe path and name.
  What they share goes in one `<subject>.fixtures.ts` beside them, which holds
  no test, is imported by specs only and imports no other fixtures file; a
  helper several subjects use, such as `rejection` or janus-webhooks'
  `test/deliveries.ts`, goes in `test/` instead. The build writes
  declarations only for the files the `exports` entries reach, and no entry
  reaches a spec or a fixtures file, so none ships;
  `verify:artifacts` does not count one as a build input, and fails on a
  tarball that ships one. A fixture that
  *ships* is named `fixtures.ts` in its folder, with no dotted prefix, as
  `src/conformance/` does. A split spec's server stays one per file:
  `redisPerFile()` in the Redis adapters' `test/case.ts`, and `mongoPerFile()`
  in `packages/janus-kit/src/mongo/connect.fixtures.ts`, register its
  `beforeAll`/`afterAll` in each spec file that calls them.
- `test/types/` is typechecked by `tsc --noEmit` and **never run**. A list
  split by behaviour becomes a folder, `test/types/<area>/`, one file per
  behaviour and a `fixtures.ts` for what they share
  (`test/types/permissions/`); the numbering of its cases runs across the
  folder.
- In `packages/janus`, a fixtures file under `src/auth/`, `src/permissions/`
  or `src/stores/` is read by the scan in `src/auth/outage.scan.spec.ts`: no
  `catch` and no two-argument `.then` in it.
- MongoDB, in `@softistx/janus-mongo` and `@softistx/janus-kit/mongo`:
  `mongodb-memory-server-core` as a single-node replica set, binary cached in
  `.cache/mongodb`, one server per spec file, a clean database per case —
  dropped between cases, or a new one. Measured in nxgt-data: starting a
  mongod costs ~300 ms warm, dropping a database costs milliseconds.
- Redis, in `@softistx/janus-redis`, `@softistx/janus-webhooks-redis` and
  `@softistx/janus-kit/drizzle`: a real `redis-server` per spec file, started by
  `test/server.ts` through `redis-memory-server`, which compiles the pinned
  version (7.4.1) from source into `.cache/redis/<version>` the first time.
  The root `test` runs the packages in parallel, so up to three suites ask
  for that build at once: `test/build-lock.ts` lets one build while the others
  wait, then find the binary built. `redis-memory-server`'s own lock is not
  enough — it takes a lock older than 110 seconds as stale, and a loaded
  machine builds for longer; a second `make` in the same `extracted/` then
  fails a suite. The lock is the folder `.cache/redis/<version>.building`, holding
  the builder's PID; a lock whose process died is moved aside by `rename`,
  which only one waiter can win, and removed.
  `$JANUS_REDIS_VERSION` compiles another version instead; `$REDIS_BIN` names a
  binary to run and skips the build — a Valkey's `valkey-server` works.
- PostgreSQL: `@softistx/janus-drizzle` runs every case on the server
  `$JANUS_POSTGRES_URL` names, or on PGlite without one. `@softistx/janus-kit`
  runs its drizzle cases on PGlite, and only `connectKit() over a PostgreSQL
  URL` on that server.
- **The floors the READMEs promise are measured, not claimed.** CI's nightly `full` job
  runs everything on PostgreSQL 17 and Redis 7.4.1; its `floors` job, after it (one job at a time), runs only the suites a floor concerns on the oldest version each
  README allows — `@softistx/janus-drizzle` and the kit's PostgreSQL-URL case
  on PostgreSQL 15, the two Redis adapters and the kit's drizzle specs, whose
  Redis is real, on Redis 7.0 (7.0.15), the two Redis adapters on Valkey 7.2
  (Valkey's first line, a built binary from download.valkey.io); the steps
  for the `@softistx/redis`, `@softistx/drizzle` and `@softistx/telemetry` floors run the
  kit's whole suite on that Redis 7.0 and PostgreSQL 15. The library
  peers' floors run there too, through `scripts/run-on-peer-floor.ts`, which
  points the named packages' link to a peer at the floor's tarball, runs a
  command, and puts the links back — never touching `package.json` or
  `bun.lock`. The peer is any lowercase npm name, scoped (`@softistx/mongo`) or
  not (`graphql`) — an old name with capitals, such as `JSONStream`, is
  refused; so is a malformed one, or a version other than an exact one, before
  anything is fetched. It runs `@softistx/mail` 1.5.0 under
  `janus-mail`, `@softistx/redis` 0.14.0 under `janus-redis`, `janus-webhooks-redis`
  and the kit, `@softistx/drizzle` 0.8.0 under `janus-drizzle` and the kit, and
  `@softistx/telemetry` 0.3.0 under `janus-telemetry` and the kit (added when the
  lock moved off those floors, 2026-10-11). `@softistx/mongo` 0.30.1 runs the
  same way in the `Oldest driver` job, under `janus-mongo`, `janus-oauth-mongo`,
  and the mongo specs of the kit and `janus-social`. A lock bump that lifts another
  peer above its floor adds a step here. Locally, the command the step runs, for instance
  `bun scripts/run-on-peer-floor.ts @softistx/mail@1.5.0 janus-mail --
  bash -c 'cd packages/janus-mail && bun test src scripts && bun run typecheck'`;
  a link it refuses as left by an interrupted run is fixed by `bun install`.
  A floor the rest of the workspace also resolves cannot be linked over:
  graphql-yoga and the `@graphql-tools/*` packages resolve graphql 17 from
  Bun's store, so one package's link at 16.9.0 gives its specs two copies of
  graphql. `scripts/run-in-floor-project.ts` runs those instead: it packs the
  package and its `workspace:` siblings, installs them in a scratch project
  (hoisted) with the floors, `--single` ones overridden for every package,
  and everything else the package lists at the version the workspace
  resolves, refuses the install unless it holds exactly one copy of each
  `--single` floor and both the copied sources and the packed package resolve
  every floor, imports the packed package, and runs the command in a copy of
  the package's directory — all but its `node_modules` and `dist/`, with
  the root's `tsconfig.base.json` beside it — then removes the project. It
  runs `@softistx/janus-graphql` on `graphql` 16.9.0, `@envelop/core` 5.0.0,
  `@graphql-tools/utils` 10.0.0 and `graphql-ws` 6.0.0 — an optional peer,
  whose WebSocket specs run there too — one copy of graphql; graphql-yoga keeps
  its own newer `@envelop/core` and `@graphql-tools/utils`, nested. A second step
  runs `@softistx/janus-oauth` (its `/graphql` subpath) on `graphql` 16.9.0, its one
  floor, one copy: `bun scripts/run-in-floor-project.ts janus-oauth
  graphql@16.9.0 --single graphql -- bash -c 'bun test src && bun run typecheck'`. A floor
  outside the package's peer range, or not a peer of it, is refused before
  anything is made. Locally, after `bun run build`, with the scratch space
  under `TMPDIR`: `bun scripts/run-in-floor-project.ts janus-graphql
  graphql@16.9.0 @envelop/core@5.0.0 @graphql-tools/utils@10.0.0
  graphql-ws@6.0.0 --single graphql -- bash -c 'bun test src && bun run
  typecheck'`.
  A README that states a new floor adds it to that job; a
  floor that fails there means the README is wrong, and the owner decides what
  it promises instead; it is never made green by testing a newer version.
  Locally: `JANUS_REDIS_VERSION=7.0.15 bun test src` where 7.0.15 compiles —
  its bundled jemalloc fails with GCC 16, and then `REDIS_BIN` names a 7.0
  `redis-server` instead, such as the one in the `redis:7.0.15` image
  (`docker cp <container>:/usr/local/bin/redis-server …`);
  `REDIS_BIN=<valkey-server>` for Valkey.
- **CI's nightly `Newest peers` job tests the other end of every peer range.** The
  `ci` and `full` jobs run the lockfile, and the `floors` job runs the floors. This one,
  in parallel, runs `scripts/newest-peers.ts` — a byte copy of nxgt-data's —
  which rewrites every manifest that installs a peer to the newest end of its
  range (`@nxgt/*` `>=<floor> <1`, `mongodb`, `drizzle-orm`, `zod`, `hono`,
  `graphql` `^17.0.0`, `@envelop/core`, `@graphql-tools/utils`, `graphql-ws`,
  `typescript` `^6.0.3 || ^7.0.0`, the last alternative, so 7), deletes `bun.lock`, installs, then builds,
  typechecks, tests (PostgreSQL 17 through `.github/actions/postgres`, a `docker run`, the mongod and Redis caches
  under the `full` job's keys) and verifies the artifacts. Run on 2026-10-06 it
  resolved `@softistx/redis` 0.7.0, `@softistx/mongo` 0.19.1, `@softistx/drizzle` 0.6.3,
  `@softistx/telemetry` 0.2.2, `@softistx/mail` 1.0.1, `mongodb` 7.7.0, `drizzle-orm`
  1.0.0-rc.5, `hono` 4.13.13, `graphql` 17.0.2, `zod` 4.6.5 and TypeScript
  6.0.3, and passed. Run by hand again on 2026-10-10, once the `typescript` peer took 7 in, it resolved TypeScript 7.0.2 and passed build, typecheck (`test/types` and its `@ts-expect-error` cases included), the `@softistx/janus` specs and `verify:artifacts`. TypeScript 7 ships no JS compiler API, so the two files that ask the language service for completions, `janus/src/permissions/completions.model.spec.ts` and `completions.fixtures.ts`, import TypeScript 6 through an alias devDependency, `typescript-6` (`npm:typescript@~6.0.3`), which the script leaves alone: `tsc` stays the peer's. Nothing a package ships evaluates TypeScript; the peer is for the type-level API. It leaves out Biome, the changeset checks, the
  committed-generated-code check and the two extra PostgreSQL runs
  (node-postgres, postgres.js, PGlite), which depend on the code and not on
  the peers. It is informational, not a required check: an upstream release
  can turn it red with no change here. Run the script on a throwaway checkout,
  never commit what it writes. The first run on a cold machine can fail the
  janus-mongo specs on their 5 s timeouts while mongod downloads; run it again.
- **Settle an expected rejection where it is created**, with `.then(ok, ko)`. A
  rejection awaited too late is counted unhandled by Bun and fails the test with
  the very error it was checking — *a loaded CI runner fails where an idle
  laptop passes*.
