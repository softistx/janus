---
'@softistx/janus': minor
'@softistx/janus-graphql': minor
---

feat: say which second factor opened the session. `secondFactor.confirm` answers `method: 'totp'`, `secondFactor.recover` `method: 'recovery'` and `secondFactor.confirmPasskey` `method: 'passkey'` (new types `SecondFactorProof` and `SecondFactorSignedIn`), so an application can alert on a recovery-code sign-in or record its own `amr` value. The session's `amr` is unchanged and the method is not stored on it. `confirmSecondFactor` and `recoverSecondFactor` in `@softistx/janus-graphql` answer a new `method` field (`totp` or `recovery`) on `SecondFactorSignedIn`, and `confirmSecondFactorPasskey` answers `method: "passkey"` on `PasskeySignedIn` (null after `passkeySignIn`).
