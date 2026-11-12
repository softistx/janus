# Troubleshooting

By the `reason` of a refusal, then by the errors that are thrown.

A passkey registered with `discoverable` unset (a verifier or version before 0.1.12) cannot sign in with `passkeys.firstFactor`: register it again.

## `{ ok: false, reason: 'malformed' }`

The response is not what `toJSON()` of a credential makes, or is the wrong ceremony: a registration sent to sign-in, a `webauthn.create` where `webauthn.get` was expected, an absent user presence, truncated authenticator data, or a credential id other than the stored one. Check what your client sends: the object as `JSON.stringify(credential)` makes it.

## `{ ok: false, reason: 'challenge' }`

The browser signed another challenge than the one the core stored: an expired or reused ceremony, or two tabs. Start the ceremony again.

## `{ ok: false, reason: 'origin' }`

`rp.origins` lists exact origins. Add `http://localhost:3000` (the port included) for development, never in production. The core also accepts `http://127.0.0.1:<port>` (any other `http` host is refused), but browsers refuse an IP address as `rpId`, so prefer `localhost`.

```ts
origins: ['https://app.example.com', 'http://localhost:3000'],
```

## `{ ok: false, reason: 'rpId' }`

The `rpId` must be the page's domain or a parent of it, and the same value at registration and sign-in. A passkey registered under `example.com` is not offered to `other.com`.

## `{ ok: false, reason: 'userVerification' }`

`rp.userVerification` is `required` and the authenticator did not verify the user. Use `preferred` unless the policy needs it.

## `{ ok: false, reason: 'signature' }`

The signature does not verify against the stored public key: a credential id paired with another credential's key, or a tampered response. Check that `credential` is the passkey of `response.id`.

## `{ ok: false, reason: 'counterRegression' }`

The authenticator reported a counter at or below the stored one (neither being `0`). Treat it as a possible clone: the core reports it.

## `{ ok: false, reason: 'unsupported' }`

The response uses an attestation format or a public-key algorithm the library does not know, or one this runtime cannot verify. Passkeys here use attestation `none` and the library's default algorithms.

## An error is thrown: `Something nobody listed`, or a `TypeError`

Nothing a browser sends reaches this: its fields are checked first and a bad one is a refusal. What is thrown is a bug, a stored key that is not a COSE key, or a library message `src/refusal.ts` does not list. It is rethrown on purpose, never guessed as a refusal. If the message is a new wording of a known check after an upgrade of `@simplewebauthn/server`, add it to `refusal.ts` and its sentinel in `refusal.messages.spec.ts` (the sentinels fail first).

## An error is thrown: `A stored or core-made value is not base64url`

`credential.publicKey` (or a challenge, a user handle) is not base64url. It comes from your store or the core: look at what the store returns, byte for byte.

## A registration in another attestation format throws

A format other than `none` that the library knows is verified by the library, which needs root certificates this package does not give it, and throws or refuses as it does. Ask for attestation `none` (the default of `registrationOptions`).
