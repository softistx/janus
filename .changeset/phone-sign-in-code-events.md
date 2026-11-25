---
'@softistx/janus-webhooks': minor
'@softistx/janus-webhooks-redis': minor
'@softistx/janus-telemetry': minor
---

Know the codes sent to a phone (#1063). `@softistx/janus-webhooks` signs and verifies the new `user.phoneVerified` event, and `@softistx/janus-webhooks-redis` reads it back from its queue. `@softistx/janus-telemetry` traces `phoneCode.request`, `prepare` and `confirm`: a `janus.phoneCode.sent` event with the user, `janus.signIn.phoneCode` on the sign-in and its refusals, and `janus.mail.throttled` past the per-number limit — never the number, the code or the challenge.

`@softistx/janus-telemetry` counts the new `PHONE_CHANGE_NEEDS_PROOF` among the refusals, never the failures: a span refused with it stays ok.
