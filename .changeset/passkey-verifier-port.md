---
'@softistx/janus': minor
---

Add the `PasskeyVerifier` port that a WebAuthn library implements: the registration and authentication options, and the verification of what the browser answers, as a `PasskeyRegistration`, a `PasskeyAssertion` or a `PasskeyRefusal` with a closed `reason` (a response that does not verify is an answer, never a throw).
