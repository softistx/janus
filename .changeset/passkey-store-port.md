---
'@softistx/janus': minor
---

Add a passkey store port and its conformance suite: an optional `stores.passkeys` slot (`PasskeyStore`, `PasskeyRecord`), a memory implementation in `createMemoryStores()`, a `passkeys` conformance group with its outage cases, and `deleteUserPasskeys` on user deletion.

Add the `passkeyRegistration` token kind (`TokenKind`): the challenge of one passkey registration in progress.
