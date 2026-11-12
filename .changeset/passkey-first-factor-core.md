---
'@softistx/janus': minor
---

Passkey as a first factor (passwordless sign-in). With `passkeys: { firstFactor: true }`, a user registers a passkey without an active TOTP, `auth.passkeys.signInOptions()` and `auth.passkeys.signIn(challenge, response)` open a session with the passkey alone (user verification required, `authenticatedAt` set), and disabling TOTP keeps the passkeys. A refused assertion throws `CredentialError` with the new reason `'passkey'`; a missing, spent or lapsed challenge is a `TOKEN_*` error. The `PasskeyVerifier` port's `registrationOptions` input gains an optional `discoverable`. Default behaviour is unchanged.
