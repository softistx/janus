---
'@softistx/janus': minor
---

Add `copyCredentials({ from, to, take })`, an operator step that copies one user's password hash, TOTP seed (opened with the source's keys and sealed again for the target user), passkeys (with their `rpId` and `userHandle`) and social links onto a user of another janus instance, for an account merge. Everything is validated before the first write; a target's own password or second factor is never overwritten; a credential id or social subject held by another target user is refused; re-running skips what the target holds. Recovery codes cannot be copied (they are keyed to the user and the instance), so the report says `recoveryCodesReset`. Refusals are a `CopyCredentialsRefusal` with a `reason`. No event is emitted.
