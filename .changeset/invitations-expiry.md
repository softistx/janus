---
'@softistx/janus-mongo': minor
---

`syncMongoInvitations(db, { expiry: { graceDays, keepAccepted } })` configures the `expiry` TTL index: `graceDays` (an integer of 0 or more, default 30) is how long a lapsed invitation stays, and `keepAccepted: true` (default `false`) keeps accepted invitations for good, as a history. A wrong shape is a `TypeError` before any I/O. A changed `expiry` on a live collection makes the sync drop and recreate the index. Defaults are unchanged.
