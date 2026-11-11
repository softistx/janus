---
'@softistx/janus-mongo': patch
---

`createMongoInvitations` implements `findPendingInvitation`, one indexed read served by the existing `pendingUnique` index: no sync or upgrade step. Fixes #624
