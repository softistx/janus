# Roadmap

Where `@softistx/janus-passkeys` is heading. A direction, not a commitment: no dates.

## Now

Nothing yet.

## Not planned

- **Attestation statement verification** — the AAGUID is kept for display; passkeys here are a second factor, not a device policy.

## Shipped

- **A software authenticator for tests** — 0.3.0. `softwareAuthenticator()` at `@softistx/janus-passkeys/testing` registers and signs with ES256 on WebCrypto, `none` attestation and the browser's JSON shape, with an option for each refusal case (origin, rp id, user verification, counter, ...). [#674](https://github.com/softistx/nxgt-janus/pull/674)
- **Total refusals at sign-in** — 0.3.0. Every verification failure is a passkey refusal (an unlisted `SimpleWebAuthnError` code or message, a non-`Error` and an undecodable stored key become `malformed`/refused), so a known credential and an unknown one fail the same way. [#672](https://github.com/softistx/nxgt-janus/pull/672)
- **Discoverable registration** — 0.2.0. `registrationOptions` honours the core's `discoverable` input (resident key and user verification required) for passwordless sign-in with `passkeys.firstFactor`.
- **The first release** — 0.1.0. `simpleWebAuthnVerifier()`, the `PasskeyVerifier` of `@softistx/janus` on `@simplewebauthn/server`: registration and sign-in verification with attestation `none`, and a bad response answered as a refusal, never a throw.
