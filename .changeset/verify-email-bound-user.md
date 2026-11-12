---
'@softistx/janus': minor
'@softistx/janus-mongo': minor
'@softistx/janus-drizzle': minor
'@softistx/janus-redis': minor
---

`verifyEmail.confirm(token, { user })`, on each type and at the root, binds the confirmation to one user: a token issued to another user is `TOKEN_UNKNOWN`, is not spent and writes nothing. `TokenStore.consumeToken` takes an optional fourth `userId` that is part of the atomic spend; the memory, MongoDB, Drizzle and Redis stores and the conformance suite implement it.
