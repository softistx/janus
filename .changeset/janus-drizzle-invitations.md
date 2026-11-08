---
'@softistx/janus-drizzle': minor
---

`createDrizzleInvitations(db, { tables })`: the PostgreSQL `InvitationStore` of `@softistx/janus`' opt-in invitations port, and an opt-in `invitations` table in `defineJanusTables()` (an application without invitations exports and migrates nothing). Its constraints: a unique `code_hash`, a partial unique index on `(scope, email) where status = 'pending'` (one pending invitation per scope and address), and indexes for the scope listing and for `deleteExpiredInvitations`, which is implemented since PostgreSQL has no TTL. Peer floor `@softistx/janus` 0.43.0.
