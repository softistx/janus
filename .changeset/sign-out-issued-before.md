---
"@nxgt/janus": minor
"@nxgt/janus-mongo": minor
"@nxgt/janus-drizzle": minor
"@nxgt/janus-redis": minor
---

`signOutEverywhere(user, { except, issuedBefore })` takes an `issuedBefore: Date` that ends only the sessions created strictly before it, so a late retry after a credential change spares the sessions opened since. The `SessionStore.revokeUserSessions` port takes it as an optional fourth argument (`issuedBefore?: Date`); the memory, Mongo, Drizzle and Redis stores implement it and the conformance suite checks it. A custom store that ignores the argument would end every session: add the `createdAt < issuedBefore` condition.
