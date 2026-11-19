---
'@softistx/janus': minor
---

fix(second-factor): record amr `rec` for a recovery code ([#960](https://github.com/softistx/nxgt-janus/issues/960)). A session opened by `secondFactor.recover` (and the GraphQL `recoverSecondFactor` that calls it) now stores `amr: [..., 'rec', 'mfa']` (RFC 8176) instead of `otp`, so tokens built from the session tell a recovery-code sign-in from an authenticator code, which keeps `otp`. `AMR.recoveryCode` is `['rec', 'mfa']`. Sessions already stored keep `otp`; check for `rec` to spot a recovery-code sign-in. The session is on the result as `session.id`.
