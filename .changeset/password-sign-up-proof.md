---
'@softistx/janus': patch
---

`signUp` no longer answers a session when the holder of the address proved it (by a code or a link) between the account being written and its session being opened: the proof drops the password, so that session is revoked and the call rejects with `LOGIN_TAKEN`.
