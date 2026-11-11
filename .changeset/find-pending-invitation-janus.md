---
'@softistx/janus': minor
---

`InvitationStore` gains an optional `findPendingInvitation(scope, email)`: the pending invitation of an address in a scope, lapsed or not, or `null`. `issue` and `importHistory` use it instead of paging every pending invitation of the scope and comparing addresses client-side; a store without it is paged as before. The memory store implements it and the invitation conformance suite checks it (`invitations.find-pending`, skipped when absent). Fixes #624
