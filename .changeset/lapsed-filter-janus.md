---
'@softistx/janus': minor
---

`invitations.list` and `invitations.count` take `lapsed: 'exclude' | 'only'`: `'exclude'` leaves lapsed invitations (stored `pending`, `expiresAt` at or before now) out and keeps every other record, `'only'` keeps only them, absent changes nothing, and with `status` it intersects. The list cursor is bound to it. The `InvitationStore` port gains `lapsed: { mode, now } | null` on `InvitationPageRequest` and `InvitationFilter` (`InvitationLapsedFilter`): a custom `InvitationStore` must honour `filter.lapsed` in `listScopeInvitations` and `countScopeInvitations`, which the new conformance cases check; the memory store does. Fixes #598
