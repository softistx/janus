---
"@softistx/janus-oauth-mongo": patch
---

`createMongoOAuth(undefined)` and `createMongoOAuth(null)` now throw a `TypeError` that names the missing `Db`, instead of an obscure driver error.
