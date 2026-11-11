---
"@softistx/janus-graphql": minor
---

`invitationResolvers`' `authorize(action, subject, ctx)` now also gets what the call is about in `subject`: `input` for `issue` (scope, email, name, role, locale), `invitation` for `resend` and `revoke` (the stored invitation, read before authorizing; an id that names none in the scope is `NOT_FOUND` without calling `authorize`) and `page` for `list` (status, limit, after). Additive: a guard that ignores them keeps working. The `InvitationSubject` type is exported. Fixes #571.
