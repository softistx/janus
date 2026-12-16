---
'@softistx/janus': minor
'@softistx/janus-graphql': minor
---

A second-factor sign-in can be refused by policy before it opens anything. `secondFactor.confirm` and `secondFactor.recover` take a `guard(user)` option (`SecondFactorSignInOptions`), run once the code matched and before the code is spent, the factor written or any session or device token created. `secondFactorResolvers({ signInGuard })` wires it to `confirmSecondFactor` and `recoverSecondFactor` as `(user, ctx) => void | Promise<void>`, the shape of `passkeyResolvers({ signInGuard })`: a throwing guard queues no session cookie and no device-trust cookie. Needs `@softistx/janus` with the `guard` option.
