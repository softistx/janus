---
'@softistx/janus': minor
'@softistx/janus-social': minor
---

feat(social): map a provider's upstream `acr` / `amr` into the session's `amr`. A social provider takes `federatedAmr: { acr?, amr? }`, a fixed mapping from upstream values to RFC 8176 methods (`mfa`, `otp`, ...), recorded beside `fed`; `SocialIdentity` gains `amr`, and `oidcProvider` / `oidcStepUp` read the ID token's claims and take the option. Nothing is mapped without it. [#937](https://github.com/softistx/nxgt-janus/issues/937)
