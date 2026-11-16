---
'@softistx/janus': minor
---

Accept WebAuthn related origins: `passkeys.relatedOrigins?: string[]` lists origins on another host than `rpId` (https, or the local dev hosts `origins` already allows; no path). They skip the on-`rpId` check and are accepted beside `origins` by registration and sign-in. `origins` keeps its strict rule, and its off-`rpId` error now points to the new option. The application serves `/.well-known/webauthn` on the `rpId` host.
