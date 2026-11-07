---
'@softistx/janus-passkeys': patch
---

With `@simplewebauthn/server` 14.1.0, a wrong origin or RP ID threw instead of answering `{ ok: false, reason: 'origin' | 'rpId' }`. The library now reports them with the codes `UNEXPECTED_ORIGIN` and `UNEXPECTED_RP_ID`; they are refused again, on 14.0.x and 14.1.x. A misconfigured expected origin or RP ID (`BAD_ARGUMENT`) is still thrown.
