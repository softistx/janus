---
'@softistx/janus': minor
---

feat(janus): add a second factor for a passwordless user type whose identifier is an e-mail ([#891](https://github.com/softistx/nxgt-janus/issues/891)). `secondFactor` (`enroll`, `activate`, `confirm`, `recover`, `regenerateRecoveryCodes`, `disable`, `recoveryCodesLeft`) now exists on such a type, with the e-mail as the authenticator app's account name; the sign-in code, magic link, `signInProven` and social completion answer a second-factor challenge once the factor is active. A passkey first-factor sign-in asks for none. Behaviour of password types is unchanged. In an instance given `secondFactor`, those sign-ins, and `stepUp.request`, on a passwordless type with an e-mail are typed `SignInResult` instead of `SignedIn` and `StepUpByEmail | StepUpByApp` instead of `StepUpByEmail`.

Migration: only if you configured `secondFactor` on a passwordless type with an e-mail (it could not be enrolled before, so nothing signed in with a challenge). Those sign-ins now return `SignInResult`: narrow on `status` (`'signedIn'` or `'secondFactor'`) before reading `token`. `stepUp.request` answers `StepUpByEmail | StepUpByApp`: narrow on `via` before reading `code`. Out of scope and still untyped on such a type: `secondFactor.confirmPasskey`.
