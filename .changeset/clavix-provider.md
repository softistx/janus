---
"@softistx/janus-social": minor
---

Add `clavixProvider()`, "Sign in with Clavix" as a preset over `oidcStepUp`'s engine: give the issuer, the client id, the path of the secret file and the callback. Pushed authorization requests and DPoP are always on, the issuer is `https`, the client secret is read once from a file only its owner can access (never an option value), and a sign-in whose ID token carries an unverified e-mail is refused. `trustProviderMfa` (off by default) records `mfa` in the session's `amr` when the ID token's `acr` or `amr` shows a second factor, so your own second-factor step can be skipped. Additive. [#1091](https://github.com/softistx/janus/issues/1091)
