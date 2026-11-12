---
'@softistx/janus': minor
---

Passkey as a first factor (passwordless sign-in). With `passkeys: { firstFactor: true }`, a user registers a passkey without an active TOTP, `auth.passkeys.signInOptions()` and `auth.passkeys.signIn(challenge, response)` open a session with the passkey alone (user verification required, `authenticatedAt` set), and disabling TOTP keeps the passkeys. A refused assertion throws `CredentialError` with the new reason `'passkey'`; a missing, spent or lapsed challenge is a `TOKEN_*` error. The `PasskeyVerifier` port's `registrationOptions` input gains an optional `discoverable`. With a first factor, a type that has an e-mail registers a passkey only once the e-mail is verified (`EMAIL_UNVERIFIED`), and the assertion must carry the user handle. `signInOptions` and `signIn` are on the type only with `firstFactor: true` as a literal. Default behaviour is unchanged.
