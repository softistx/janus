---
'@softistx/janus-passkeys': minor
---

A software authenticator for your tests, at `@softistx/janus-passkeys/testing`: `softwareAuthenticator()` registers and signs with ES256 on WebCrypto, `none` attestation and the browser's JSON shape, with an option for each refusal case (origin, rp id, user verification, counter, ...). It is the one this package's own specs run, so consumers no longer copy a helper and a CBOR encoder.
