# Roadmap

Where `@softistx/janus-passkeys` is heading. A direction, not a commitment: no dates.

## Now

Nothing yet.

## Not planned

- **Attestation statement verification** — the AAGUID is kept for display; passkeys here are a second factor, not a device policy.

## Shipped

- **Discoverable registration** — 0.1.12. `registrationOptions` honours the core's `discoverable` input (resident key and user verification required) for passwordless sign-in with `passkeys.firstFactor`.
- **The first release** — 0.1.0. `simpleWebAuthnVerifier()`, the `PasskeyVerifier` of `@softistx/janus` on `@simplewebauthn/server`: registration and sign-in verification with attestation `none`, and a bad response answered as a refusal, never a throw.
