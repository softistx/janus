---
'@softistx/janus-mongo': minor
---

`createMongoInvitations(db, { collection })` and `syncMongoInvitations(db, { collection, ...syncOptions })` take the name of the invitations collection, for an application that already has an `invitations` collection of its own. Pass the same name to both. The default stays `'invitations'`, and an empty or non-string name is a `TypeError`.
