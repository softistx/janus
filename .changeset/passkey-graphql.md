---
'@softistx/janus-graphql': minor
---

Add the opt-in passkey fields: `janusPasskeyTypeDefs` (also `graphql/janus-passkeys.graphqls`) and `passkeyResolvers({ auth, type?, answerToken?, device? })`. Queries `passkeys` and `passkeyRegistrationOptions`; mutations `registerPasskey`, `renamePasskey`, `removePasskey` and `confirmSecondFactorPasskey`, which finishes a sign-in's second factor with a passkey and sets the session cookie (or answers `token` with `answerToken`; `device` tracks the device). WebAuthn options, responses and assertions travel as JSON strings; a text that is not JSON is `BAD_USER_INPUT`, 400, before anything is spent. `PASSKEY_INVALID` now carries its `field` and `PASSKEY_LIMIT` its `maxActive` in `extensions`. The social SDL's `SocialSecondFactor` gains, additively, `methods` and `passkeyOptions`. New types `PasskeyAuth`, `PasskeyResolvers`, `PasskeyResolversOptions` and `PasskeyTypeApi`.
