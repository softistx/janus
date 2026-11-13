---
'@softistx/janus-social': minor
---

The step-up OpenID Connect preset is renamed `oidcStepUp` (options `OidcStepUpOptions`, guide `docs/guide/oidc-step-up.md`). Its old name `clavix` and `ClavixOptions` stay as deprecated aliases of the same function and type; move to `oidcStepUp`. Behaviour is unchanged, except that wiring errors now read `oidcStepUp: ...`.
