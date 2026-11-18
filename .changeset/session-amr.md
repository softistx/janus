---
'@softistx/janus': minor
'@softistx/janus-mongo': minor
'@softistx/janus-redis': minor
'@softistx/janus-drizzle': minor
---

feat(janus): record the authentication methods a session proved ([#889](https://github.com/softistx/nxgt-janus/issues/889)). `SessionRecord.amr` holds the RFC 8176 methods of the sign-in (`pwd`, `otp`, `hwk` + `user`, `fed`, `mfa` once a second factor is proved), extended by each `stepUp.confirm` and `stepUp.confirmPasskey`; `Session.amr` carries it on `authenticate` and every `SignedIn`, beside `authenticatedAt`, the time of the last proof. `AMR` (the mapping) and `isMultiFactor(session)` are exported. A session stored before reads `amr: []`.

Additive. A store of your own: `SessionRecord.amr` is optional and `reauthenticateSession(id, at, amr?)` replaces it when given; the conformance suite has a case (`sessions.amr`). `@softistx/janus-drizzle` needs `ALTER TABLE "sessions" ADD COLUMN "amr" text[];` (see its migrations guide); Mongo and Redis need nothing.
