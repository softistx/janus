---
'@softistx/janus-mongo': minor
---

`syncMongoInvitations(db, { expiry })` takes `keepRevoked` (keeps revoked invitations) and `keepLapsed` (keeps lapsed pending ones) past the TTL, each independent of the other and of `keepAccepted`, so history imported with `importHistory` is not dropped 30 days after its `expiresAt`. With all three options the index drops nothing. **Run `syncMongoInvitations` with the new options**: the sync recreates the `expiry` index. Fixes #599.
