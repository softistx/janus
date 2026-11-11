---
"@softistx/janus": minor
"@softistx/janus-mongo": minor
"@softistx/janus-drizzle": minor
---

Invitations carry an opaque `ref` to the application's own record, and can be filtered, ordered and counted. `invitations.issue` takes `ref` (1 to 100 characters, kept as given, answered as `invitation.ref`, `null` when none); `invitations.list(scope, { status?, role?, ref?, order?: 'asc' | 'desc', limit?, after? })` filters on role and ref and pages newest first with `order: 'desc'`; `invitations.count(scope, { status?, role?, ref? })` answers how many match. The `InvitationStore` port gains optional, additive pieces: `InvitationRecord.ref`, `role`, `ref` and `order` on the page request, and an optional `countScopeInvitations` (the core pages through `listScopeInvitations` without it). `createMemoryInvitations` and the conformance suite cover them. `@softistx/janus-mongo` stores `ref` and adds the `scopeRef` index (`syncMongoInvitations` creates it; documents stored before read as `ref: null`). `@softistx/janus-drizzle` adds a nullable `invitations.ref` column and an `invitations_scope_ref_id` index: **a migration is needed if you use invitations** (see the migrations guide, "To 0.18"). Fixes #560.
