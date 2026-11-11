---
'@softistx/janus-mongo': minor
---

`syncMongoInvitations(db, { expiry: { keepRevoked: true } })` keeps revoked and lapsed pending invitations past the TTL, beside `keepAccepted`, so history imported with `importHistory` is not dropped 30 days after its `expiresAt`. With both options the index drops nothing. **Run `syncMongoInvitations` with the new option**: the sync recreates the `expiry` index. Fixes #599.
