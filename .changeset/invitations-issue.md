---
'@softistx/janus': minor
'@softistx/janus-telemetry': patch
'@softistx/janus-hono': patch
'@softistx/janus-graphql': patch
---

`janus({ invitations })` adds `auth.invitations`: `issue`, `resend`, `revoke`, `list` and `preview`. The block takes the store (`createMemoryInvitations()`), `type` (required with several user types), `lifetime` (`'7d'`), `maxPending`, `create`, `onAccepted` (read by `accept`, which follows) and `events`. `issue` answers `{ invitation, code }` once, a 32-byte code of which only the sha256 is stored. Issuing again for an address that has a pending invitation, lapsed or not, revokes it and makes a new one. `resend` gives a pending invitation a new code and lifetime; `revoke` takes it back; `list` pages one scope's invitations oldest first; `preview` reads the invitation a code names without spending it, narrowed to an `InvitationPreview` (`id`, `scope`, `email`, `name`, `role`, `locale`, `expiresAt`, and `needsPassword`, so the page can show its password field before it calls `accept`) since it is unauthenticated. `resend` of a lapsed invitation takes a place like an `issue`, so with `maxPending` set it is refused with `INVITATION_LIMIT` when the scope is full.

Three new refusals: `INVITATION_INVALID` (400, `field`), `INVITATION_LIMIT` (409, `maxActive`) and `INVITATION_NOT_PENDING` (409), with `InvitationInvalidError`, `InvitationLimitError` and `InvitationNotPendingError`; an exhaustive switch over `JanusErrorCode` must handle them. `JanusError['field']` also names `scope`, `email`, `role`, `locale`, `invitedBy` and `code`. The events (`invitation.issued`, `invitation.resent`, `invitation.revoked`) go to the block's own listener and never carry the address or the code. `assertInvitationStore` checks a store's shape, as `assertApiKeyStore` does. `invitations` is a reserved user type name.

`@softistx/janus-telemetry` classifies the new codes as refusals. `@softistx/janus-hono` and `@softistx/janus-graphql` carry `maxActive` on `INVITATION_LIMIT` and `field` on `INVITATION_INVALID`.
