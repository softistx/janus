---
'@softistx/janus-oauth': minor
---

Add `lifetimes.refreshReuseGrace`, off by default. A refresh token shown again
within that time of its rotation (at most `'60s'`) is answered with a new pair in
the same grant instead of revoking the grant, so two concurrent refreshes of one
client no longer sign it out. The reuse is still reported as
`oauth.refresh.reused`, with `data.tolerated: true`.

A stolen token used inside the window is not detected: keep it to a few seconds.
Without the option nothing changes. No store change and no migration.
