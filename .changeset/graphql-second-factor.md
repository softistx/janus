---
'@softistx/janus-graphql': minor
---

Add an opt-in TOTP second-factor schema: `janusSecondFactorTypeDefs` (also `graphql/janus-second-factor.graphqls`) and `secondFactorResolvers({ auth, type?, answerToken?, device?, freshWithin?, guard?, sendStepUpCode? })` cover the sign-in challenge, `confirmSecondFactor`, `recoverSecondFactor`, enroll, activate, `regenerateRecoveryCodes`, `disableSecondFactor`, `secondFactor`, `requestStepUp`, `confirmStepUp` and `sessionConfirmedUntil`, with `secondFactorViewerFields` for your own `Viewer` and `secondFactorChallengeOut` for your sign-in. The freshness window, the guard before each write and the step-up mail are options and hooks, not defaults.
