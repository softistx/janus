---
"@softistx/janus": minor
---

Add `setEmailVerified(user, verified, options?)` on every user type with an e-mail: an administrator's way to set or clear the `emailVerified` flag alone. Unlike `verifyEmail.proveFirst`, it keeps the password, avatar and second factor and revokes no session or API key. Turning the flag on sends `user.emailVerified`.
