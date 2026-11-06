---
'@softistx/janus': minor
---

Add passkeys as a second factor: `janus({ passkeys: { rpId, rpName, origins, verifier, userVerification?, freshWithin? } })` — refused by the types without `secondFactor` or a store with a `passkeys` slot — and `auth.<type>.passkeys` with `registrationOptions`, `register` (fresh), `list`, `rename` and `remove` (fresh). A passkey is registered only by a user whose TOTP is active. New events `user.passkeyAdded` and `user.passkeyRemoved`, new codes `PASSKEY_INVALID` (400) and `PASSKEY_TAKEN` (409) on `PasskeyError`, and `PASSKEY_LIMIT` (409) on `PasskeyLimitError` (10 passkeys per user by default), `tokens.passkeyRegistration` (`'5m'`), and the `Passkey`, `PasskeysApi` and `PasskeysConfig` types. Both events carry `passkey: { credentialId, name }`. Disabling a user's TOTP deletes their passkeys, one `user.passkeyRemoved` each. A `switch` over `UserEventType`, `JanusErrorCode` or `statusOf`'s codes must handle the new members.
