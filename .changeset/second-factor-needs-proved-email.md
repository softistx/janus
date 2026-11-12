---
"@softistx/janus": minor
---

`secondFactor.enroll`, `secondFactor.activate`, `passkeys.registrationOptions` and `passkeys.register` now refuse a user whose e-mail was never verified, on a type that holds an e-mail, with `EMAIL_UNVERIFIED` (403, `EmailUnverifiedError`). Before, an account could enroll a factor or register a passkey and lose it unannounced at its first sign-in by code or link, since `proveFirstEmail` removes the factors and passkeys of an unproved account. **Behaviour change, on by default**: an app that offers enrollment before the e-mail is proved must send `verifyEmail` first (or refuse the screen while `user.emailVerified` is false); a passkey beside a TOTP, which was allowed on an unverified account, is refused too. A type with no e-mail is not asked, and the first-proof removal is unchanged for a factor stored earlier. Fixes #693.
