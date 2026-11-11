---
'@softistx/janus': patch
---

`invitations.issue`: concurrent issues for one address no longer revoke each other's invitation. An issue replaces only the invitation that was pending when it began; when a concurrent issue wins the place first, the loser throws `INVITATION_PENDING` and leaves the winner pending, so exactly one invitation stays pending. The store conformance suite gains `invitations.insert.one-pending.concurrent`, which holds that a store's `insertInvitation` is atomic for one scope and address (no schema or validator change).
