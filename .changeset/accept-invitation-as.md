---
'@softistx/janus': minor
---

`auth.invitations.acceptAs({ code, user })`: a user who is already signed in accepts an invitation sent to their verified address, without a password or a new session. It claims the invitation, records them as `acceptedBy` and calls `invitations.onAccepted`; if that throws, the claim is released. Of concurrent claims, `accept` included, exactly one wins.
