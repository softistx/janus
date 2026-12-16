---
'@softistx/janus': minor
'@softistx/janus-mongo': patch
'@softistx/janus-redis': patch
'@softistx/janus-drizzle': patch
---

`SessionStore.reauthenticateSession(id, at, amr?)` now merges instead of overwriting: `authenticatedAt` becomes the later of the stored stamp and `at`, and `amr` is added to the stored methods (a set union that keeps their order). Two confirmations racing on one session, such as a `sessions.reauthenticate` and a step-up confirm, can no longer lower the stamp or drop a method the other proved. `@softistx/janus-mongo` merges in one `findOneAndUpdate` (`$max` on `authenticatedAt`, `$addToSet` with `$each` on `amr`), `@softistx/janus-drizzle` with `greatest()` and an array union in one `UPDATE`, `@softistx/janus-redis` in its Lua script, and the in-memory store the same way. The conformance suite gains `sessions.reauthenticateMerge`, which an adapter of your own must now pass: merge inside the write, never read, merge and write back (see the adapters guide and the troubleshooting entry).
