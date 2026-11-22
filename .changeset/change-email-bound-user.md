---
"@softistx/janus": minor
---

`changeEmail.confirm(token, { user })` binds the link to the signed-in user, on each type and at the root, as `verifyEmail.confirm` does: a token issued to another user is `TOKEN_UNKNOWN`, is not spent and writes nothing, so its owner can still use it. Without the option nothing changes. The option type is exported as `ChangeEmailOptions`.
