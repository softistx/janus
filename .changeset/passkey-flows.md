---
'@softistx/janus': minor
---

Add passkeys as a second factor: `janus({ passkeys: { rpId, rpName, origins, verifier, userVerification?, freshWithin? } })` — refused by the types without `secondFactor` or a store with a `passkeys` slot — and `auth.<type>.passkeys` with `registrationOptions`, `register` (fresh), `list`, `rename` and `remove` (fresh). A passkey is registered only by a user whose TOTP is active. New events `user.passkeyAdded` and `user.passkeyRemoved`, new codes `PASSKEY_INVALID` (400) and `PASSKEY_TAKEN` (409) on `PasskeyError`, `tokens.passkeyRegistration` (`'5m'`), and the `Passkey`, `PasskeysApi` and `PasskeysConfig` types. A `switch` over `UserEventType`, `JanusErrorCode` or `statusOf`'s codes must handle the new members.
