---
'@softistx/janus': minor
---

`create(fields, { id })` keeps an id the caller already has, so users moved in from another system keep the `sub` their records are keyed by. The id must be a lowercase UUIDv7 (`USER_INVALID` otherwise) and no user may hold it: a taken id is refused with `LOGIN_TAKEN`, the conflict a taken login raises, and nothing is written. `user.created` carries that id. Without `id`, the core mints one as before. The core handles it; the built-in adapters need no change, and a custom store must echo `createdAt`, `logins`, `fields` and the password hash as written from `insertUser`.
