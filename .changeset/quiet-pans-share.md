---
'@softistx/janus-oauth': minor
---

Add `lifetimes.refreshReuseGrace`, off by default. A refresh token shown again
within that time of its rotation (at most `'60s'`) is answered with a new pair in
the same grant instead of revoking the grant, so two concurrent refreshes of one
client no longer sign it out. The reuse is still reported as
`oauth.refresh.reused`, with `data.tolerated: true`.

At most 20 uses of one spent token are tolerated; the next one revokes the grant.

The cost: whoever holds a copy of the token and uses it inside the window gets a
chain of their own, which can last until `refreshTokenMax`. Neither side then
presents a spent token, so later reuse detection no longer exposes that copy;
revoking the grant ends every chain. Set the smallest window that covers the
client's real races, a few seconds, and watch the tolerated events.

The option needs a store with the new optional `claimRefreshReuse` (the memory
store and `@softistx/janus-oauth-mongo` have it): over one without,
`createOAuthServer` throws a `TypeError`. A custom store adds it as one
conditional update. Without the option nothing changes, and no record needs
migrating.
