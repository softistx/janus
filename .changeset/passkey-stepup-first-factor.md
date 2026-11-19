---
'@softistx/janus': minor
---

Passkey step-up for a passkey-only user. With `passkeys: { firstFactor: true }`, `stepUp.request(user, { via: 'passkey' })` and `stepUp.confirmPasskey` no longer need an active TOTP, and when none stands the options ask for user verification and an assertion without it is refused (`CODE_INVALID`). Default behaviour is unchanged: without `firstFactor`, a passkey stays a second factor beside a TOTP and the step-up is `SECOND_FACTOR_NOT_ENROLLED`. Fixes [#951](https://github.com/softistx/nxgt-janus/issues/951).
