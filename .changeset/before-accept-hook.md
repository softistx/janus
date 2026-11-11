---
'@softistx/janus': minor
'@softistx/janus-telemetry': patch
'@softistx/janus-graphql': patch
---

Add `invitations.beforeAccept`: a hook that runs when a code names a pending invitation, before anything is written, and can refuse by returning `false`. `accept` then throws `INVITATION_REFUSED` (403, `InvitationRefusedError`) and the invitation stays pending.

An exhaustive switch over `JanusErrorCode` must handle the new `INVITATION_REFUSED` code (`@softistx/janus-telemetry` counts it as a refusal; `@softistx/janus-graphql` documents it on `acceptInvitation`).
