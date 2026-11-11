---
'@softistx/janus-graphql': minor
---

`invitationResolvers({ describeScope })` names the organization behind an invitation's scope: `describeScope(scope, ctx)` answers `{ name }` or `null`, and `JanusInvitationPreview.organization` (a nullable `String`) carries the name, so the accept page can say which school or workspace the invitee joins. Nothing is stored in janus. Additive: without the option, `organization` is `null`.
