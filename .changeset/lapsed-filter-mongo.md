---
'@softistx/janus-mongo': patch
---

The invitation store honours the `lapsed` filter of `list` and `count` (a `$nor` on pending and `expiresAt <= now`). Fixes #598
