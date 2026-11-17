---
'@softistx/janus-social': minor
---

Per-request step-up in the OpenID Connect presets. A `social.start({ stepUp: { acrValues, maxAge } })` flow now sends `acr_values` and `max_age` (also in a pushed authorization request) and reports the ID token's `acr` and `auth_time` on the identity, so the core can check them.

- **`oidcProvider`, `oidcStepUp` and `clavix` support it** (`supportsStepUp: true`). **`google` and `microsoft` do not** (`supportsStepUp: false`): neither honours `acr_values`, so a flow asking for a step-up through them is refused at `start`. `github` and `oauth2Provider` say nothing, which the core reads as no.
- **`oidcStepUp` with fixed values** holds both: the flow's request and the fixed `acrValues` / `maxAge` must hold, so the URL carries the `acr_values` they share and the smaller `max_age`; no value in common is a `TypeError` that surfaces as `PROVIDER_ERROR` (`reason: 'refused'`).
- **Behaviour change: `oidcStepUp`'s fixed-value refusal is now `SOCIAL_STEP_UP_UNMET`** (403), no longer `PROVIDER_ERROR` with `reason: 'refused'`. Code that catches the old code for this refusal must catch the new one.
- **Behaviour change: the `auth_time` tolerance of `oidcStepUp` is the core's**: an `auth_time` between `now - maxAge - 60 s` and `now + 60 s`, compared in milliseconds. It used to allow 60 s ahead only and compare whole seconds, so a sign-in up to 60 s older than `maxAge` now passes (and `maxAge: 0` means roughly the last minute).
