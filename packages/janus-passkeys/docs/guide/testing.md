# Testing with the software authenticator

`@softistx/janus-passkeys/testing` is a software WebAuthn authenticator for your
tests. It signs with ES256 keys on WebCrypto, attests with `none`, and returns the
browser's JSON shape (`toJSON()`), so a registration or a sign-in runs through
`simpleWebAuthnVerifier()` (or `@softistx/janus` itself) with no browser.

## A registration and a sign-in

```ts
import { simpleWebAuthnVerifier } from '@softistx/janus-passkeys';
import { ORIGIN, RP_ID, softwareAuthenticator } from '@softistx/janus-passkeys/testing';

const verifier = simpleWebAuthnVerifier();
const rp = { rpId: RP_ID, rpName: 'Example', origins: [ORIGIN], userVerification: 'preferred' as const };

declare const challenge: string;
declare const next: string;
const device = await softwareAuthenticator();

const registered = await verifier.verifyRegistration({
	rp,
	response: await device.register({ challenge }),
	expectedChallenge: challenge,
});

const signedIn = await verifier.verifyAuthentication({
	rp,
	response: await device.assert({ challenge: next, counter: 1 }),
	expectedChallenge: next,
	credential: { credentialId: device.credentialId, publicKey: device.publicKey, counter: 0, transports: [] },
});
```

`challenge` is the base64url string the core stored. `device.credentialId` and
`device.publicKey` (COSE, base64url) are what the verifier stores. Pass your own
bytes, `softwareAuthenticator(bytes)`, for a fixed credential id.

## Turning a refusal on

Every field of a ceremony is an option; a default is a well-formed, accepted one.

| Option | Default | Turn it to get |
| --- | --- | --- |
| `origin` | `ORIGIN` | `origin` (a different origin) |
| `rpId` | `RP_ID` | `rpId` |
| `type` | `webauthn.create` / `webauthn.get` | `malformed` (a wrong ceremony type) |
| `userPresent` | `true` | `malformed` (user presence is required) |
| `userVerified` | `true` | `userVerification` under a `required` policy |
| `backupEligible`, `backedUp` | `false` | the backup flags a synced passkey sets |
| `counter` | `0` on register, `1` on assert | `counterRegression` (not above the stored one) |
| `userHandle` | none | a discoverable assertion's user handle (base64url) |
| `attestation` | `none` | `unsupported` (a format the library does not know) |

```ts
const wrongOrigin = await device.register({ challenge, origin: 'https://evil.example' });
// verifyRegistration(...) answers { ok: false, reason: 'origin' }
```

## Notes

- It is for tests: it holds keys in memory and never leaves the process. Do not
  ship it in an application bundle.
- It needs `crypto.subtle` and `Buffer`: Bun or Node 20+ test runners, not a browser.
- The authenticator is the one this package's own specs use, so a verifier change
  that breaks it breaks them first.
