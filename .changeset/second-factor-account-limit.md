---
'@softistx/janus': minor
---

Wrong second-factor codes at sign-in are now limited per account, not only per challenge (#865). `secondFactor.confirm` and `secondFactor.recover` count every code tried, on any challenge of the account, in a per-account window: `secondFactor.throttle`, `{ attempts: 10, window: '15m' }` by default, `false` to count nothing. Past the limit they refuse, the right code included, with `CODE_INVALID`, `attemptsLeft: 0`, `reason: 'throttled'` and `retryAfter`, and leave the challenge unspent. The window is the account's own, apart from the one `regenerateRecoveryCodes`, `spendRecoveryCode` and a step-up share. **The default tightens behaviour**: an account that tries more than ten second-step codes in 15 minutes, challenges included, is refused until the window ends. New type `SecondFactorThrottleConfig`.
