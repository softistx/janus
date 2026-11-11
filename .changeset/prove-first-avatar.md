---
'@softistx/janus': patch
---

`verifyEmail.proveFirst`, and the first proof by `magicLink.confirm`, `signInCode.confirm` and `verifyEmail.confirm` with `{ firstProof: true }`, also clear `user.avatar`, so the real owner of the address inherits no state of the unproved holder. `user.avatarRemoved` is sent with the `formerAvatarId`, so the application can delete the image.
