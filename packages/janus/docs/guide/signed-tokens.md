# Signed tokens

A signed, expiring token carries a small payload and an expiry under an HMAC.
Use it for a link the application hands out and checks later without a store:
a download URL, an unsubscribe link, a confirmation step. Nothing is stored,
and **nothing is hidden**: the payload is readable by whoever holds the token;
it only cannot be changed or extended. For a secret, use `sealerFor`; for a
single-use proof, use a stored one-time token (magic links and sign-in codes
store a hashed secret, so they do not use this helper).

```ts
import { parseSealingKeys, signToken, verifyToken } from '@softistx/janus';

const keys = parseSealingKeys(process.env.LINK_KEYS ?? '');

const token = signToken(keys, 'download', { file: 'invoice-42.pdf' }, { expiresIn: '15m' });
// v1.<key id>.<base64url payload>.<base64url HMAC-SHA-256>

const verified = verifyToken<{ file: string }>(keys, 'download', token);
if (verified === null) {
	// expired, changed, another purpose, or a key no longer held: answer 404
}
verified?.payload.file; // 'invoice-42.pdf'
verified?.expiresAt; // Date
```

- `keys` is the `{ id, key }` list of `sealerFor` (32 random bytes in base64,
  `openssl rand -base64 32`). The first key signs, every key verifies.
- `purpose` names what the token is for. Each key is derived for it
  (HKDF-SHA-256), so a `download` token never verifies as an `unsubscribe`
  one, nor under the second factor's keys. Keep a purpose stable.
- `expiresIn` is a duration (`'15m'`, `'7d'`, or milliseconds). A token stops
  verifying at its expiry instant. `clock` (`{ now() }`, e.g. `fixedClock`)
  replaces the system clock in specs (its `sleep` is optional and unused here).
- The payload is any JSON value; it comes back as a JSON round trip.
- `verifyToken` answers `null` for any bad token and never throws for one;
  the signature is compared in constant time.
- **Rotation**: put the new key first and keep the old ones until their
  tokens have expired. `needsResign` is `true` for a token signed under
  another key than the first.
- Keep tokens short: `verifyToken` answers `null` above 8 KiB.

`TypeError`s (wiring, never a request): an empty or badly formed key list, an
empty or over 256 characters purpose, a duration that is not above zero, a
payload JSON cannot carry (`undefined`, a function), and a payload that makes
the token longer than 8 KiB (`signToken: the token is over 8 KiB; keep the payload small`).
