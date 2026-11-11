---
'@softistx/janus-graphql': minor
---

`JanusInvitationPreview` answers `type`, the user type the invitation is for, so the page an invitee lands on can adapt its wording or flow (staff versus guardian) without a second call. Additive: the core's preview already carried it, and the SDL (both copies) and `PreviewOut` now expose it.
