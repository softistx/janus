---
'@softistx/janus': minor
'@softistx/janus-graphql': minor
---

Say why an invitation code is refused. `INVITATION_INVALID` keeps its code and its `field: 'code'`, and now carries a `reason`: `unknown` (no such code), `expired` (pending past its lifetime), `accepted` or `revoked`, on `invitations.accept` and `invitations.preview`. `@softistx/janus` exports the `InvitationRefusal` type and sets `JanusError.reason`; `@softistx/janus-graphql` puts it in `extensions.reason` of an `INVITATION_INVALID` (and of no other code). A code the invitation of which cannot be told from an unknown one (an inactive account, a taken login, a claim lost to a concurrent write, a type no longer configured) stays `unknown`. The change is additive.
