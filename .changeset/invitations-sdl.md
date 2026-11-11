---
"@softistx/janus-graphql": minor
---

The invitation SDL exposes what the core already stores and counts. `JanusInvitation` answers `ref` (the application's opaque reference) and `type` (the user type), both nullable `String`s. `issueInvitation` takes optional `ref` and `type`, passed to `invitations.issue` and to `authorize`'s `input` (omitted when not given); a wrong or missing `type` is the core's `INVITATION_INVALID` (`field: 'type'`). `invitations` takes `role`, `ref` and `order` (the new `JanusInvitationOrder` enum, `OLDEST` by default or `NEWEST`), which reach the core's `list` and `authorize`'s `page` (`role`, `ref`, `order: 'asc' | 'desc'`). `JanusInvitationPage` gains `totalCount: Int!`, how many invitations of the scope match `status`, `role` and `ref` whatever the paging, counted with the core's `invitations.count` only when the field is selected. Additive: nothing existing changes. As of 0.17.0, `invitedBy`, `revokedBy` and `resentBy` are nullable. Fixes #572.
