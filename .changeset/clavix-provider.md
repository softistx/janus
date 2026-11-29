---
"@softistx/janus-social": minor
---

Add `clavixProvider()`, "Sign in with Clavix" as a preset over `oidcStepUp`'s engine: give the issuer, the client id, the path of the secret file and the callback. Pushed authorization requests and DPoP are always on, the issuer is `https`, and the client secret is read once from a file only its owner can access (mode `0600` or `0400`, never an option value). An unverified e-mail is handed to the core as `emailVerified: false`, and the core's `EMAIL_UNVERIFIED` decides. `trustProviderMfa` (off by default) verifies the ID token's signature and, when its `acr` or `amr` shows a second factor, records `mfa` in the session's `amr` and sets `satisfiesSecondFactor`, so the core signs a user with an active second factor in without its own challenge (needs `@softistx/janus` with `satisfiesSecondFactor`). Additive. [#1091](https://github.com/softistx/janus/issues/1091)
