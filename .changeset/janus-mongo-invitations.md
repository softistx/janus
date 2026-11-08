---
'@softistx/janus-mongo': minor
---

`createMongoInvitations(db)` and `syncMongoInvitations(db)`: the MongoDB `InvitationStore` of `@softistx/janus`' opt-in invitations port, with the `invitations` collection definition. Its indexes: a unique `codeHash`, a partial unique index on `{ scope, email }` for `status: 'pending'` (one pending invitation per scope and address), the listing index, and a TTL index that drops an invitation 30 days after `expiresAt`. A separate, opt-in sync step, like `syncMongoApiKeys`; `deleteExpiredInvitations` is not implemented.

Needs the `@softistx/janus` minor that adds the invitations port (0.43.0) released with or before it; the peer floor rises to 0.43.0.
