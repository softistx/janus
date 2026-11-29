---
"@softistx/janus": minor
---

A social provider can opt in to `satisfiesSecondFactor: true`: when its `federatedAmr` mapping grants a multi-factor session (`mfa`, or `hwk` with `user`) for the sign-in, the core opens the session without its own second-factor challenge. Off by default, so every existing provider is challenged as before; a value that is not a boolean is a `TypeError`. Additive. [#1091](https://github.com/softistx/janus/issues/1091)
