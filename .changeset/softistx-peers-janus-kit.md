---
'@softistx/janus-kit': minor
---

BREAKING: depends on `@softistx/mongo`, `@softistx/redis`, `@softistx/drizzle` and `@softistx/telemetry` from GitHub Packages in place of the `@nxgt/*` packages of the same names. Install the `@softistx/*` package(s) and drop the `@nxgt/*` one(s), then change your imports; the peer floor is raised to the `@softistx` release listed in `peerDependencies`.
