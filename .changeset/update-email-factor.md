---
'@softistx/janus': minor
'@softistx/janus-hono': patch
'@softistx/janus-graphql': patch
'@softistx/janus-telemetry': patch
---

`update` now refuses to move the e-mail of a user who holds a second factor (active or waiting) or at least one passkey (#699). It throws the new `EmailChangeNeedsProofError` (`EMAIL_CHANGE_NEEDS_PROOF`, status 409) and writes nothing: the new address is unproved, and its first proof by code or link would drop the factor and the passkeys. Move such an e-mail with `changeEmail`, which proves the new address and keeps them. An `update` that keeps the e-mail (a change of case included), changes other fields, or targets a user with neither is unchanged. `passkeys.register` also re-reads the e-mail after its insert and withdraws the passkey when it stopped being proved. `janus-hono` and `janus-graphql` answer the code with its 409 through `statusOf`, and `janus-telemetry` records it as a refusal. An exhaustive switch over `JanusErrorCode` must handle `EMAIL_CHANGE_NEEDS_PROOF`.
