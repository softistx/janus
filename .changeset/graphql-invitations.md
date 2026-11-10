---
"@softistx/janus-graphql": minor
---

Invitations over GraphQL: the opt-in SDL `janusInvitationTypeDefs` (also `graphql/janus-invitations.graphqls`) and `invitationResolvers({ auth, authorize, sendInvitation?, answerCode?, answerToken?, device?, inviterType? })` — `invitations`, `issueInvitation`, `resendInvitation`, `revokeInvitation`, `invitationPreview` and `acceptInvitation`. `authorize` is required and the only guard (`false` answers `NOT_FOUND`); the code goes through `sendInvitation`, or is answered with `answerCode`, and every such response is `no-store`. A new invitee's accept sets the session cookie. Needs `@softistx/janus` with `invitations`. Fixes #547.
