---
'@softistx/janus': minor
---

First-factor passkeys no longer need `secondFactor`: with `passkeys: { firstFactor: true }` and no TOTP, `janus()` wires without a sealing key (nothing is sealed), and `auth.passkeys` is on the type. Passkey origins now also accept `http://127.0.0.1` on any port, beside `http://localhost`, for local development; any other `http` host is still refused.
