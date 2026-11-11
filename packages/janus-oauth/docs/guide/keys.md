# Signing keys

`SigningKeyStore` is the port that holds the keys JWT access tokens are
signed with (`accessTokens: { format: 'jwt', keys }`, see
[JWT access tokens](jwt.md)). It comes with a memory reference, the rotation
step and the JWKS, which `createOAuthEndpoints` serves at `jwks_uri`. Keys are generated
with [`jose`](https://github.com/panva/jose): **ES256** by default, **EdDSA**
(Ed25519) when you ask for it.

## Life of a key

| Status | Signs | In the JWKS | Meaning |
| --- | --- | --- | --- |
| `next` | no | yes | Published `lead` ahead, so clients have cached it before it signs |
| `current` | yes | yes | At most one |
| `retired` | no | until `publishUntil` | Tokens it signed still verify; it leaves `retireAfter` after retirement |

A `SigningKeyRecord` holds `kid` (the RFC 7638 thumbprint), `alg`, `status`,
`publicJwk`, `privateJwk`, `createdAt`, `activateAt` (when a `next` key is due),
`activatedAt`, `retiredAt` and `publishUntil`.

## The rotation step

```ts
import { createMemorySigningKeys, rotateSigningKeys } from '@softistx/janus-oauth';

const keys = createMemorySigningKeys();

const done = await rotateSigningKeys(keys, {
	now: new Date(),
	lead: '1h',
	retireAfter: '2h',
	every: '90d',
	alg: 'ES256',
});
// { inserted: ['<kid>'], promoted: [] }
```

Call it from your scheduler, hourly is plenty. Each call reads the store and:

1. with no `current` key (a fresh store, or the current one retired): promotes the oldest `next` key at once, even before its `activateAt`, else inserts a `current` one;
2. promotes the `next` key once its `activateAt` has come (the previous
   `current` becomes `retired`, published until `now + retireAfter`);
3. when the `current` key has signed for `every - lead` and no `next` exists,
   inserts a `next` key due at `now + lead`.

Time is passed in, and the step is idempotent. Several instances may run it:
`promote` is atomic, so one wins. Set `retireAfter` to at least your longest
access token lifetime, and `lead` to at least the longest a client or resource
server caches your JWKS. `retire(kid, at, publishUntil)` is the emergency stop
for one key; it is not part of the step. After it the next step replaces the key at once; clients that have not fetched the JWKS since the `next` key appeared fail to verify until they do.

## Serving the JWKS

With JWT access tokens on, `createOAuthEndpoints` serves it for you (`endpoints.jwks`, `GET /jwks.json`, `Cache-Control: public, max-age=300`). To serve it by hand:

```ts
import { publicJwks } from '@softistx/janus-oauth';

export async function jwks() {
	return Response.json(await publicJwks(keys, new Date()), {
		headers: { 'cache-control': 'public, max-age=300' },
	});
}
```

Only public members (`kty`, `crv`, `x`, `y`, `kid`, `alg`, `use`) are
published, whatever a record holds.

## Writing an adapter

Implement `findKeys(now)`, `findCurrentKey(now)` (the `current` key alone, private JWK decrypted, `null` when none: signing reads it so one token costs one decryption), `findPublicKeys(now)` (the same keys, no private JWK, nothing decrypted), `insertKey`, `promote` and `retire` (see the
docblocks on `SigningKeyStore`) and run the suite:

```ts
import { describe, it } from 'bun:test';
import { describeSigningKeyStores } from '@softistx/janus-oauth/conformance';

describeSigningKeyStores({
	name: 'my keys',
	harness: {
		async open() {
			return { store: await openMyKeys(), close: () => closeMyKeys() };
		},
	},
	runner: { describe, it },
});
```

The rules: an absence is `null`, `[]` or `false` and a failure throws `StoreFailure`;
`promote` retires every current key and promotes the next one **in one atomic
step** (a transaction, or a conditional update), and of concurrent calls one
answers `true`; `findKeys` answers retired keys only before their
`publishUntil`. **At most one `current` and at most one `next`**: `insertKey` answers `false`, writing nothing, when the `kid` or a key of the same status is held, and of concurrent inserts exactly one answers `true`; `promote` retires every `current` key. On MongoDB that is a partial unique index on `(partition, status)`, or on `status` when there is no partition, for the values `current` and `next`, and a transaction for `promote` that retires the current key(s) first. Give the harness `faults` too, so the outage cases run. **The store holds the private JWK, so encrypt it at rest** (for
example AES-GCM with a key from your secret manager) and never log a record.

## Traps

- Never log a `SigningKeyRecord`, a `findKeys` or a `findCurrentKey` answer: only `publicJwks()` leaves the process.
- `findKeys`, `findCurrentKey`, `findPublicKeys` and `publicJwks` take `now`: a store never reads a clock.
- `every` must be longer than `lead`, or the step throws a `TypeError`.
