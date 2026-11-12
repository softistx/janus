---
'@softistx/janus-passkeys': patch
---

Fix an enumeration oracle in sign-in: every verification failure is now a passkey refusal. `refusalFor` no longer re-throws an unlisted `SimpleWebAuthnError` code, an unlisted message or a non-`Error` (they become `malformed`), and a stored public key that does not decode is refused instead of throwing, so a known credential and an unknown one fail the same way.
