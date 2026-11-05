---
'@softistx/janus-webhooks-redis': minor
---

BREAKING: depends on `@softistx/redis` from GitHub Packages in place of the `@nxgt/*` packages of the same names. Install the `@softistx/*` package(s) and drop the `@nxgt/*` one(s), then change your imports; the peer floor is raised to the `@softistx` release listed in `peerDependencies`.
