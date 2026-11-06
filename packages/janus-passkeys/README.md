# @softistx/janus-passkeys

The WebAuthn verifier behind passkeys in [`@softistx/janus`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus),
on [@simplewebauthn/server](https://simplewebauthn.dev). `@softistx/janus` owns
the ceremony (the challenge, its storage, the user, the counter rule); this
package only shapes the JSON the browser needs and verifies what it answers.

> Not published yet: the package is private until the passkeys effort lands.

```ts
import { simpleWebAuthnVerifier } from '@softistx/janus-passkeys';

const verifier = simpleWebAuthnVerifier(); // answers the core's PasskeyVerifier

const rp = {
	rpId: 'example.com', // yours: the domain credentials are scoped to
	rpName: 'Example',
	origins: ['https://app.example.com'], // yours: every origin a response may come from
	userVerification: 'preferred',
} as const;

const options = await verifier.authenticationOptions({ rp, challenge, allow: [] }); // challenge: base64url, made by the core
const answer = await verifier.verifyAuthentication({ rp, response, expectedChallenge: challenge, credential });
if (!answer.ok) console.warn(answer.reason); // a refusal is an answer, never a throw
```

## Install

```sh
bun add @softistx/janus-passkeys @softistx/janus
```

## API

`simpleWebAuthnVerifier(): PasskeyVerifier` assembles with no I/O. The four calls:

| Call | Answers |
| --- | --- |
| `registrationOptions({ rp, user, challenge, exclude })` | The JSON for `navigator.credentials.create`, with attestation `none` |
| `verifyRegistration({ rp, response, expectedChallenge })` | `PasskeyRegistration` (`credentialId`, COSE `publicKey`, `counter`, `transports`, `aaguid`, `backupEligible`, `backedUp`) or `PasskeyRefusal` |
| `authenticationOptions({ rp, challenge, allow })` | The JSON for `navigator.credentials.get` |
| `verifyAuthentication({ rp, response, expectedChallenge, credential })` | `PasskeyAssertion` (`counter` to store, `backedUp`, `userVerified`) or `PasskeyRefusal` |

A `PasskeyRefusal` is `{ ok: false, reason }`, `reason` one of `malformed`,
`challenge`, `origin`, `rpId`, `userVerification`, `signature`,
`counterRegression`, `unsupported`. The package defines no error class.

## Traps

- **A bad response is a refusal, not an exception.** Only an unexpected failure
  of the library or the runtime throws. Do not wrap the calls in a `catch` that
  answers "refused".
- **The challenge is base64url, and the library's own string handling would
  double-encode it.** This verifier decodes it first, so the browser signs the
  exact string the core stored. Do not call `@simplewebauthn/server` with the
  same string yourself.
- **Counters.** A new counter that is not above the stored one is
  `counterRegression`, unless either is `0` (many authenticators, synced
  passkeys included, never count). An equal non-zero counter is refused too.
- **Attestation is `none`.** The statement is not verified; a response in any
  other format is refused as `unsupported` or `malformed`. The `aaguid` is
  data the authenticator claims, for display only.
- **Reasons come from the library's messages.** `@simplewebauthn/server` fails
  with plain `Error`s; a message this package does not know is `malformed`.
  `refusal.ts` is the one table, and a spec per reason holds it.
- **`origins` is exact.** `https://app.example.com` does not admit
  `https://example.com`.

## Type safety

The port's types are checked in `@softistx/janus` (`test/types/port/passkey-verifier.ts`, six `@ts-expect-error` cases).

See [docs](./docs/README.md).
