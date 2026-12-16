---
'@softistx/janus': minor
---

A password-reset link can be looked at without spending it, and a reset can be refused before anything is written. `resetPassword.inspect(token)` answers the id of the user the link was issued to (at the root of several types, `{ id, type }`), or `null` for an unknown, spent, lapsed or stale link, all alike so it cannot tell which users exist; it writes nothing and leaves the link valid. `resetPassword.confirm(token, password, { beforeConfirm })` runs `beforeConfirm(user)` once the link is known to be usable and before it is spent, the password set, the e-mail marked verified or any session ended: a throw aborts with nothing written and the link still valid. Both read through the store's optional `findToken` (`UNSUPPORTED` without it).
