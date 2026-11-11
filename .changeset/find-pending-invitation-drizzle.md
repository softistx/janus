---
'@softistx/janus-drizzle': patch
---

`createDrizzleInvitations` implements `findPendingInvitation`, one indexed read served by the existing partial unique index on `(scope, email)` where `status = 'pending'`: no migration. Fixes #624
