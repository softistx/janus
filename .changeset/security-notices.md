---
'@softistx/janus-mail': minor
---

Add `securityNotices({ mail, user, when?, device?, providerLabel? })`, a `janus({ events })` listener that sends the notices of the security events that have a template, in the account's language: password changed or reset (not a first password), e-mail changed (to the former address), two-factor enabled and disabled, recovery code used, new device (with `device`), social account and passkey added or removed. `user.passkeyCloneSuspected` and `user.recoveryCodesRegenerated` have no template and send nothing. `@softistx/mail` stays at `>=1.4.0 <2`: `pickLocale` and `WantedLocales` are in 1.4.0.
