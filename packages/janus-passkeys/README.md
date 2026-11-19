# @softistx/janus-passkeys

The WebAuthn verifier behind passkeys in [`@softistx/janus`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus),
on [@simplewebauthn/server](https://simplewebauthn.dev). `@softistx/janus` owns
the ceremony (the challenge, its storage, the user, the counter rule); this
package only shapes the JSON the browser needs and verifies what it answers.

```ts
import type { PasskeyCredential, PasskeyRelyingParty } from '@softistx/janus';
import { simpleWebAuthnVerifier } from '@softistx/janus-passkeys';

declare const challenge: string; // base64url, made and stored by the core
declare const response: unknown; // the browser's JSON, as received
declare const credential: PasskeyCredential; // the stored passkey

const verifier = simpleWebAuthnVerifier(); // answers the core's PasskeyVerifier

const rp: PasskeyRelyingParty = {
	rpId: 'example.com', // yours: the domain credentials are scoped to
	rpName: 'Example',
	origins: ['https://app.example.com'], // yours: every origin a response may come from
	userVerification: 'preferred',
};

const options = await verifier.authenticationOptions({ rp, challenge, allow: [] });
const answer = await verifier.verifyAuthentication({ rp, response, expectedChallenge: challenge, credential });
if (!answer.ok) console.warn(answer.reason); // a refusal is an answer, never a throw
```

## Install

The package is public on npmjs. The owner's own applications still install it from their registry `npm.softistx.com`, with the scope pointed at it
in `bunfig.toml` (`NPM_REGISTRY_TOKEN` is the registry's read token, the org
secret `NPM_REGISTRY_TOKEN` in CI, see
[Installing `@softistx` packages](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/troubleshooting.md#installing-softistx-packages)):

```toml
[install.scopes]
"@softistx" = { url = "https://npm.softistx.com/", token = "$NPM_REGISTRY_TOKEN" }
```

```sh
bun add @softistx/janus-passkeys @softistx/janus
```

`@simplewebauthn/server` is a dependency of this package, not a peer: you never import it.

## API

`simpleWebAuthnVerifier(): PasskeyVerifier` assembles with no I/O and takes no
option: the relying party travels with each call. The four calls:

| Call | Answers |
| --- | --- |
| `registrationOptions({ rp, user, challenge, exclude, discoverable? })` | The JSON for `navigator.credentials.create`, with attestation `none`. `discoverable: true` (the core sets it when `passkeys.firstFactor` is on) asks a resident key and a verified user, so the passkey can sign in alone |
| `verifyRegistration({ rp, response, expectedChallenge })` | `PasskeyRegistration` (`credentialId`, COSE `publicKey`, `counter`, `transports`, `aaguid`, `backupEligible`, `backedUp`) or `PasskeyRefusal` |
| `authenticationOptions({ rp, challenge, allow })` | The JSON for `navigator.credentials.get`; an empty `allow` is a passwordless sign-in |
| `verifyAuthentication({ rp, response, expectedChallenge, credential })` | `PasskeyAssertion` (`counter` to store, `backedUp`, `userVerified`) or `PasskeyRefusal` |

A `PasskeyRefusal` is `{ ok: false, reason }`, `reason` one of `malformed`,
`challenge`, `origin`, `rpId`, `userVerification`, `signature`,
`counterRegression`, `unsupported` ([what each means](docs/guide/refusals.md)).
The package defines no error class.

## Testing

`@softistx/janus-passkeys/testing` is **for your tests**: a software authenticator
(ES256 on WebCrypto, `none` attestation, the browser's JSON shape) whose responses
the verifier accepts, no browser needed. It is the one this package's own specs run.

```ts
import { softwareAuthenticator, ORIGIN, RP_ID } from '@softistx/janus-passkeys/testing';

declare const challenge: string;
const device = await softwareAuthenticator();
const registration = await device.register({ challenge });
const assertion = await device.assert({ challenge, counter: 2, userVerified: true });
// device.credentialId, device.publicKey: what the verifier stores
```

Each ceremony takes knobs for the refusal cases: `origin`, `rpId`, `type`,
`userPresent`, `userVerified`, `backupEligible`, `backedUp`, `counter`, `userHandle`,
`attestation`. `RP_ID` (`example.com`), `ORIGIN` (`https://app.example.com`) and
`AAGUID` are its defaults. See [the testing guide](docs/guide/testing.md).

## Traps

- **A bad response is a refusal, not an exception.** Every field the browser
  controls is checked first (JSON shape, client data, attestation object,
  authenticator data, signature), so garbage is `malformed` or `signature`.
  Whatever else fails while verifying (a library error nobody listed, a stored
  key that does not decode) is a refusal too, so a known credential and an
  unknown one fail the same way. Only your stores' failures throw.
- **The challenge is base64url, and the library's own string handling would
  double-encode it.** This verifier decodes it first, so the browser signs the
  exact string the core stored.
- **Counters.** A new counter that is not above the stored one is
  `counterRegression`, unless either is `0` (many authenticators, synced
  passkeys included, never count). A new `0` after a counted history is
  accepted, and the assertion answers the stored counter, so storing it never
  lowers the counter. An equal non-zero counter is refused too.
- **Attestation is `none`.** The statement is not verified; the `aaguid` is
  data the authenticator claims, for display only. A format the library does
  not know is `unsupported`; a known one it rejects is a refusal.
- **Reasons come from an allowlist of the library's messages.** It fails with
  plain `Error`s whose text is the only discriminator. A message not in
  `src/refusal.ts` is `malformed`, never a throw; `refusal.messages.spec.ts`
  pins the listed ones so a library bump that rewords one fails loudly.
- **A corrupt stored key is a refusal.** `credential.publicKey` comes from your
  store: one that is not base64url (or not a COSE key) is refused like any
  other failure, so look for refusals no browser explains.
- **`origins` is exact.** `https://app.example.com` does not admit
  `https://example.com`. An origin on another domain goes in the core's
  `passkeys.relatedOrigins` (and `/.well-known/webauthn` on the `rpId` host);
  the verifier accepts whatever the core passes.

Each has its symptom in [troubleshooting](docs/troubleshooting.md).

## Documentation

- [Guides](docs/README.md) — what each refusal reason means
- [Troubleshooting](docs/troubleshooting.md) — by the reason or the error you see
- [Roadmap](docs/roadmap.md) — what is next, and what is not planned
- [Passkeys in `@softistx/janus`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus#readme) — the port, the store slot and the ceremony

## Type safety, counted

**Three plausible mistakes, three refused at compile time.**
`test/types/verifier.ts` holds one `@ts-expect-error` per mistake, beside the
wiring that must keep compiling (the factory as a `PasskeyVerifier`): an option
passed to the factory, a user-verification policy outside the three, and a
success read without narrowing on `ok`. The port's own types are counted in
`@softistx/janus` (`test/types/port/passkey-verifier.ts`, six cases).

## Licence

MIT
