---
"@softistx/janus": minor
"@softistx/janus-mongo": minor
"@softistx/janus-drizzle": minor
"@softistx/janus-redis": minor
---

Add `auth.secondFactor.passkeyOptions(challenge)`: it re-reads a second-factor challenge's `passkeyOptions` without counting an attempt or spending the challenge, so a front end that keeps only the challenge (a cookie) can ask for the options again. It refuses an unknown, spent or lapsed challenge (`TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED`) and a user with no passkey (`SECOND_FACTOR_NOT_ENROLLED`). It rests on the new optional `TokenStore.findToken(tokenHash, kind)`, a read that writes nothing, implemented by the memory, MongoDB, Drizzle and Redis stores and covered by a `tokens.findToken` conformance case; a store without it makes `passkeyOptions` throw `UNSUPPORTED`. [#994](https://github.com/softistx/nxgt-janus/issues/994)
