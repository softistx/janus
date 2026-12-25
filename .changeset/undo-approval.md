---
'@softistx/janus-oauth': minor
'@softistx/janus-oauth-mongo': minor
---

Hardening: an approval can be taken back. `approve` and `approveDevice` also
answer a server-side `receipt`, and `oauth.grants.undoApproval(user, receipt)`
takes back what that one approval gave (`'restored'`, `'revoked'`, `'changed'`
or `'gone'`), never leaving more access than stood before. New event
`oauth.grant.restored`, and `oauth.grant.revoked` gains the reason
`approval.undone`.

With that capability, a consent over a standing grant writes it, or closes it
to narrow it, only as it was read; a device approval that loses that write is
refused with `invalid_request` (reason `approval.raced` when its tokens had
been issued and the grant still stood). After several lost writes in a row, a
consent inherits no standing detail and sweeps the grant's tokens. A consent
that asked for no authorization details no longer takes them from a revoked
grant, with any store.

The store capability is optional (`withdrawApproval`, `restoreGrant`, both or
neither); the memory and MongoDB stores implement it, with no migration and no
sync. A store without it behaves as before. A hand-built `OAuthServer` double
must add the new members: `grants.undoApproval`, and `receipt` in the answers
of `approve` and `approveDevice`.
