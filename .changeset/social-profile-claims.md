---
"@softistx/janus-social": minor
"@softistx/janus": minor
---

`SocialIdentity` gains optional `givenName`, `familyName` and `locale`, so a social sign-up can start an account with a first name, a last name and a language. They are trimmed and left out when the provider sends none or a blank value. The OpenID Connect engine reads `given_name`, `family_name` and `locale` from the ID token (and from userinfo, for a connection with `userinfo: true`, where the ID token lacks them); the `google`, `microsoft`, `oidc` presets and connections fill them, `github` leaves them out. `SocialProfile`, which `social.signUp` receives, carries them. Additive: nothing changes for an application that ignores them.
