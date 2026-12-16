---
'@softistx/janus': minor
'@softistx/janus-graphql': minor
---

A second-factor sign-in can be refused by policy before it opens anything. `secondFactor.confirm`, `secondFactor.recover` and `secondFactor.confirmPasskey` take a `guard(user)` option (`SecondFactorSignInOptions`), run once the code (or the passkey assertion) matched and before the challenge is spent, the factor written or any session or device token created. `secondFactorResolvers({ signInGuard })` wires it to `confirmSecondFactor` and `recoverSecondFactor`, and `passkeyResolvers({ signInGuard })` now also guards `confirmSecondFactorPasskey` (and no longer requires `firstFactor: true`), as `(user, ctx) => void | Promise<void>`, the shape of `passkeyResolvers({ signInGuard })`: a throwing guard queues no session cookie and no device-trust cookie. Needs `@softistx/janus` with the `guard` option.
