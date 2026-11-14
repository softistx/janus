---
'@softistx/janus': minor
---

Add `secondFactor.spendRecoveryCode(user, code, options?)`, which spends one recovery code outside a sign-in, for an app that checks a user's recovery code from an existing session (turning the second factor off for a lost phone). It answers `{ user, recoveryCodesLeft }` and opens no session, sends no event and no sign-in notice. Its attempts are counted per user per 15-minute window, five, in the count `regenerateRecoveryCodes` and a step-up confirmed with the app share: past the fifth, every call is `CODE_INVALID` with `attemptsLeft: 0`, `reason: 'throttled'` and `retryAfter`, the right code included. A code that does not match or was already used is `CODE_INVALID` with `attemptsLeft`; a user without an active factor is `SECOND_FACTOR_NOT_ENROLLED`. Fixes #770.
