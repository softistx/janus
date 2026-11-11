---
"@softistx/janus": minor
"@softistx/janus-graphql": patch
---

`invitations.get({ id, scope })` reads one invitation by id: the same `Invitation` as `list` (with `ref`), or `null` when it is unknown or absent from that scope. One store read through the existing `InvitationStore.findInvitation`, so no store changes: a store outage throws, it is never `null`. `@softistx/janus-graphql` resend and revoke read the stored invitation with `get` instead of paging the scope's list. The conformance case `invitations.get` checks `findInvitation`'s scope and absence. Fixes #577.
