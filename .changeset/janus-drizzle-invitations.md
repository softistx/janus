---
'@softistx/janus-drizzle': minor
---

`createDrizzleInvitations(db, { tables })`: the PostgreSQL `InvitationStore` of `@softistx/janus`' opt-in invitations port, and an opt-in `invitations` table in `defineJanusTables()` (an application without invitations exports and migrates nothing). Its constraints: a unique `code_hash`, a partial unique index on `(scope, email) where status = 'pending'` (one pending invitation per scope and address), and indexes for the scope listing and for `deleteExpiredInvitations`, which is implemented since PostgreSQL has no TTL. Needs the `@softistx/janus` minor that adds the invitations port (0.43.0) released with or before it; the peer floor rises to 0.43.0.

`DrizzleAdapterOptions['tables']` (so `createDrizzleAdapter` and `@softistx/janus-kit`'s `postgres.tables`) takes the tables with or without `invitations`: an application's own `tables` object keeps compiling. Only `createDrizzleInvitations` requires it.
