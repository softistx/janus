---
'@softistx/janus': minor
---

Add `invitations.beforeAccept`: a hook that runs when a code names a pending invitation, before anything is written, and can refuse with `{ refuse: true }`. `accept` then throws `INVITATION_REFUSED` (403, `InvitationRefusedError`) and the invitation stays pending.
