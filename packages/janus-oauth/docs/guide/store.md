# The store

`OAuthStore` is the port a database implements: everything an OAuth
authorization server must remember. `createMemoryOAuthStore()` is its
reference, kept in the process; an adapter keeps it in a database every
process reaches.

## No secret is stored

A code, an access token and a refresh token are random strings handed out
once. A record holds `hashOAuthSecret(secret)` — `sha256`, hex — and every
lookup takes the hash:

```ts
import { createMemoryOAuthStore, hashOAuthSecret, mintOAuthSecret } from '@softistx/janus-oauth';

const store = createMemoryOAuthStore();
const code = mintOAuthSecret(); // given to the client, kept nowhere
await store.insertOAuthCode({
	codeHash: hashOAuthSecret(code),
	clientId,
	userId,
	grantId,
	redirectUri,
	resource,
	scopes: ['read'],
	codeChallenge,
	codeChallengeMethod: 'S256',
	createdAt: now,
	expiresAt: new Date(now.getTime() + 60_000),
	consumedAt: null,
});

const spent = await store.consumeOAuthCode(hashOAuthSecret(code), now);
```

The memory store refuses a hash field that is not 64 hex characters with a
`TypeError`, so a code passed in plain is caught on the first call.

## Rules

1. **An absence is an answer; a failure throws.** `null`, `false`, `0`, `[]`
   and `{ status: 'absent' }` say "nothing there". An outage throws
   `StoreFailure` from `@softistx/janus`, with its `cause`. A store that catches a
   failure and answers "absent" refuses every client without a word.
2. **Each method is atomic.** Two calls to `consumeOAuthCode` on one code answer
   `consumed` once and `replayed` to the other; two to `rotateRefreshToken` on one
   token answer `rotated` once and `reused` to the other, and only the winner's
   new pair is stored; `consumeAuthorizationRequest` hands a request to one
   caller; concurrent `upsertGrant` calls on one user, client and resource
   leave one grant.
3. **A read answers a record as it is**, lapsed or revoked. Expiry and
   revocation are the caller's decision. The only fields a store writes
   itself are `consumedAt` and `rotatedAt`, and `revokedAt` through the
   `revoke…` methods. A store with its own expiry (a TTL index) may answer
   `null` for a record that lapsed.
4. **Bytes round-trip**: strings exactly, dates to the millisecond, lists in order.
   That includes the optional fields: `nonce` (request, code, tokens), `authTime`,
   `amr`, `acr` and `sid` (code, tokens), and a client's `tokenEndpointAuthMethod` and
   `secretHash`. **Absent stays absent**: write a key only when the record has it,
   never `null` or `undefined` in its place. A store written before them keeps
   working, but it drops them, and the conformance suite now fails it on those cases.
5. **Time is passed in.** A store never reads a clock: `consumeOAuthCode`
   compares `expiresAt` with the `now` it is given.

## Replays and reuse

`consumeOAuthCode` answers `replayed`, with the record, for a code already
spent, and `rotateRefreshToken` answers `reused` for a refresh token already
rotated. Neither writes. The caller revokes the grant (`code.grantId`,
`previous.grantId`) with `revokeGrant`, which revokes the grant's tokens too.

## Grants

There is one grant per user, client and resource. `upsertGrant` creates it,
or — when a standing one exists — keeps its `id` and `createdAt` and sets the
scopes and `updatedAt`. A revoked grant is never re-opened: the upsert deletes it and stores a new
grant under a new `id`, so nothing issued under the old id is honoured through
it again. An update never clears `revokedAt`: it matches a standing grant only. An `id` offered with no
row to replace is kept (the device flow records it before the grant exists), so
the contract is shared: the caller offers an existing grant's `id` only to
update it, and the server offers a new one in that case (a revoked or deleted
grant then answers another `id`, and the approval is refused as raced). An
upsert that finds the removed `id` offered again answers whatever is stored: the
store relies on its caller never offering the `id` of a grant that may be revoked. An
offered `id` held by a row of another key is never overwritten: the grant takes
a new one. The server also refuses a code issued before its grant's
`createdAt`. The upsert answers what is stored, which may carry a different `id`
from the one proposed. The revoked row is deleted, so its history is gone and
`grants.revoke(user, oldId)` then answers `false`; `revokeGrant(oldId)` still
closes the tokens stored under that id. The conformance cases
`grants.upsertReplacesRevoked`, `grants.upsertRevokedNewId` and
`grants.revokeClosesTokensOfDeletedGrant` check it.

A user id must never equal a client id: the server tells a `client_credentials` token (subject = client id) from a user's by `userId === clientId` (`subjectTypeOf`).

`findGrant` and `listUserGrants` take an optional second argument,
`{ markUnreadable: true }` (`OAuthGrantReadOptions`). The server passes it
where it ends access or lists it. A store that can hold authorization details
it cannot read answers that grant without them and with
`detailsUnreadable: true` (`OAuthGrantSummary`) rather than fail, so it can
still be listed and revoked; without the option it must fail for a standing
grant, so that such a grant is never used as one with no details (the server
also refuses to use a standing grant answered with the mark). A **revoked**
grant passes no detail on, so such a store answers it marked from
`findUserGrant` and `findGrant` with or without the option: the user can consent
again, and its old tokens are `invalid_grant`. `listClientGrants` and
`listBoundGrants` take no option and mark such a grant rather than fail the
page. A store that ignores the argument keeps working, and one that cannot hold
such a record (the memory store) has nothing to do.

`revokeGrant` marks the grant revoked and makes that visible to `findGrant`
**before** it sweeps the grant's tokens; never mark and sweep in one
transaction or one unordered batch, and reads see the latest acknowledged
write. The server stores a new token pair and then re-reads the grant
(`exchangeCode`, `exchangeRefreshToken`): a pair stored after the sweep sees the
mark and is revoked by a second `revokeGrant`, which only works if the mark was
already readable.

A narrower re-consent (`approve` with fewer scopes than the standing grant)
revokes the grant first, so its broader tokens die, then stores a new grant
with the new scopes. Refresh and `authenticate` also cap a token's scopes by the grant's.

`deleteUserGrants` is what deleting a user calls: it removes the user's
grants, tokens and codes.

### Bound grants (optional capability)

`OAuthGrantRecord.bound?` is the `{ type, id }` object a consent bound the grant
to. A store that implements `listBoundGrants` says it keeps the field:

```ts
listBoundGrants?(
	bound: OAuthBound,
	options?: OAuthPageOptions,
): Promise<OAuthPage<OAuthGrantRecord>>;
```

- `upsertGrant` stores `bound` from the new grant on a new one, sets it from the
  new grant on an existing one, and removes it when the new grant has none.
- Every read answers it verbatim.
- `listBoundGrants` pages the grants with that `type` and `id`, standing and
  revoked, whatever the user or client, in id (creation) order; an empty page
  for an object without.

A store without it is never handed a `bound`: `approve` throws a `TypeError`
instead. The conformance cases are `grants.boundRoundTrip`,
`grants.boundUpsert` and `grants.listByBound` (skipped without the
capability), and the outage case for `listBoundGrants`. The memory and MongoDB
stores implement it.

### Grants of a session (optional capability)

Back-channel logout names a session by its `sid`, and the `sid` an approval
records lives on the tokens it issues. A store that implements
`listGrantsBySid` answers which grants hold a standing token issued under one:

```ts
listGrantsBySid?(
	sid: string,
	now: Date,
): Promise<readonly { grantId: string; clientId: string }[]>;
```

- One entry per grant, in grant id order; `[]` for a session without.
- A token stands when it is not revoked and `expiresAt > now`; a refresh token
  that was rotated does not (its successor carries the same `sid`). A grant
  with only an expired access token but a standing refresh token is listed.
- A grant whose tokens carry no `sid` (an approval made without a session) is
  never listed.

```ts
// store and session stand for your own code
if (store.listGrantsBySid === undefined) {
	// No capability: fall back to a subject-only logout token (no `sid`)
	// to the clients your own records name.
} else {
	const grants = await store.listGrantsBySid(session.id, new Date());
	const clientIds = [...new Set(grants.map((one) => one.clientId))];
}
```

The conformance cases are `grants.listBySid` and `grants.listBySidStanding`
(skipped without the capability), and the outage case for `listGrantsBySid`.
The memory and MongoDB stores implement it.

### Ending a session (optional capability)

Every approval made from one sign-in session carries the same `sid`, and several
sessions of a user share one grant. So ending one session cannot go through
`revokeGrant`: the two methods below, the `sessionRevocation` capability, close
what that `sid` obtained and nothing else. A store has both or neither, and
`assertOAuthStore` refuses one of them alone.

```ts
revokeSession?(
	sid: string,
	options: { at: Date; until: Date },
): Promise<OAuthSessionRevocationCounts>; // { accessTokens, refreshTokens, codes, deviceAuthorizations }
isSessionRevoked?(sid: string, now: Date): Promise<boolean>;
```

`revokeSession` works **in this order, which is the contract**:

1. It writes the tombstone of `sid`, lapsing at `until`, and makes it readable.
   A second call keeps the later `until`.
2. It **deletes** the unconsumed codes of the `sid`. It never marks them
   consumed: a consumed code presented again is a replay, which revokes the
   whole grant. A consumed code stays, so a real replay is still told.
3. It sets the approved, unconsumed device authorizations of the `sid` to
   `denied`. A pending one has no `sid`.
4. It sets `revokedAt` to `at` on every access and refresh token of the `sid`
   whose `revokedAt` is `null`, rotated ones included.

The tombstone and the sweep are never one transaction. A request in flight can
store a token after the sweep has passed: it then asks `isSessionRevoked`,
finds the tombstone and sweeps again. So the tombstone must be readable before
the sweep starts, and a read of it must see the latest write (the primary, not a
replica that lags). `isSessionRevoked` answers `true` while `until > now`; an
outage throws, never `false`.

The counts are what this call ended: `0` for what was closed already. Both
methods are scoped to the store's partition, like every other. A lapsed
tombstone is deleted by `deleteExpiredOAuthRecords`, or by the store's own
expiry.

The conformance cases are `grants.revokeSession*` (skipped without the
capability, the device one also without `device`), and the outage cases for both
methods. The memory and MongoDB stores implement it.

### Revoking by resource

When the protected resource URL changes, `revokeGrantsByResource` closes
everything minted for the old one, for every user and client. Call it once per
old URL with `{ equals }`:

```ts
const now = new Date();
// How many would go? Writes nothing.
const would = await store.revokeGrantsByResource(
  { equals: 'https://old.example.com/mcp' },
  now,
  { dryRun: true },
);
// { grants: 12, accessTokens: 30, refreshTokens: 12 }

await store.revokeGrantsByResource({ equals: 'https://old.example.com/mcp' }, now);
```

The selector is `{ equals: resource }` or `{ differs: resource }`.
**`differs` revokes every resource but one**, and `createOAuthServer` can serve
several: `{ differs: current }` would close the grants and tokens of every
other resource the server serves. Use `differs` only on a server with a single
resource; a server with several calls `{ equals: old }` once per old URL.

Grants and tokens are matched by their own `resource` and only the standing ones are
revoked and counted, so a second call answers zeros and changes nothing, and
a record revoked earlier keeps its first `revokedAt`. Grants are marked
before the tokens are swept, as in `revokeGrant`. A database store has no
index on `resource`: the call scans the collections, which suits a cutover
step, not a request path.

### Pushed authorization requests

Pushed authorization requests ([guide](par.md)) add no method. A pushed request is an ordinary `OAuthAuthorizationRequestRecord` written with `insertAuthorizationRequest` and taken with `consumeAuthorizationRequest`, under an id of `par:` and 64 hexadecimal characters (the `sha256` of the secret in the `request_uri`, which is never stored). It lives in the same place as a pending consent request, so it needs no new collection or index. What the store owes it:

- the id is an opaque string: write and read it as given, never parse or reformat it;
- `consumeAuthorizationRequest` answers it **once**, and `null` for a lapsed one or a second call (the one-time `request_uri` rests on it);
- the server never lets `request(id)`, `approve` or `deny` act on a `par:` id.

The conformance case `requests.opaqueId` checks the id round-trip, the single consume and the lapsed `null`; `clients.requirePushedAuthorizationRequestsRoundTrip` checks that a client's `requirePushedAuthorizationRequests` is read back as written, `true` and `false` apart from absent. **A third-party store must pass both new cases.**

### DPoP fields

DPoP ([guide](dpop.md)) adds no method and five optional fields, all kept as written, absent when not given, **never `null`**:

| Record | Field | Holds |
| --- | --- | --- |
| access token | `jkt` | the thumbprint of the DPoP key the token is bound to; absent for a bearer token |
| refresh token | `jkt` | the key a public client's refresh token is bound to; the server sets the successor's to the predecessor's, a store keeps what it is given |
| authorization request, code | `dpopJkt` | the key a `dpop_jkt` parameter (or a pushed request's proof) announced; the token request must prove it |
| client | `dpopBoundAccessTokens` | `true` when the client's token requests must carry a proof; `false` and absent both mean not required |

A store that drops `jkt` is caught: after storing a bound token the server reads it back and throws a `TypeError` naming the store when `jkt` is missing, instead of issuing a token it would later accept as a bearer. The conformance cases `tokens.jktRoundTrip`, `tokens.rotateJkt`, `codes.dpopJktRoundTrip`, `requests.dpopJktRoundTrip` and `clients.dpopBoundAccessTokensRoundTrip` fail such a store first. **A third-party store must pass them**.

The replay cache is not an `OAuthStore` method: it is the separate `DPoPReplayCache` port ([DPoP](dpop.md#replay-cache-or-nonce)), with its own conformance suite, `describeDPoPReplayCaches`.

### Authorization details

[Rich authorization requests](https://www.rfc-editor.org/rfc/rfc9396) (RFC 9396) add one optional field to six records and one list to the client. **No method and no query is added.** Each is kept as written, absent when not given, **never `null` and never `[]`**:

| Record | Field | Holds |
| --- | --- | --- |
| authorization request, code | `authorizationDetails` | the details the request asked for, validated by the server |
| grant | `authorizationDetails` | the details the user allowed at the last consent |
| access token, refresh token | `authorizationDetails` | the details the token holds, possibly fewer than the grant's |
| device authorization | `authorizationDetails` | the details asked for; an approval may narrow them |
| `OAuthDeviceDecision` (approved) | `authorizationDetails` | the details approved: stored as given |
| client | `authorizationDetailsTypes` | the types the client may use (RFC 9396 §10.2); absent means none |

A detail is arbitrary JSON (`{ type, locations?, actions?, ... }`), so a store must keep it **exactly**: nested objects and arrays, the order of an array, keys such as `$x`, `a.b` or `__proto__`, unicode and fractions. The order of an object's keys does not matter (the server compares details in a canonical form), the order of the list does. Rules:

- **`upsertGrant`** sets the details from the grant it is given, as it sets the scopes, and **removes them when the grant has none** (a new consent replaces what the last one allowed, as `bound` is). A revoked grant is deleted when its user, client and resource are approved again, and the new grant has its own id and its own details; the revoked row's history is gone, and `grants.revoke(user, oldId)` then answers `false`.
- **`rotateRefreshToken`** stores the pair's details as given: the successor's may be narrower than the spent token's, or absent.
- **`decideDeviceAuthorization`** stores the details of an approved decision, and removes the asked ones when the approval carries none; a denial leaves them.
- **Every read answers them verbatim, deep-copied**: a caller that changes what it read, or what it wrote, changes nothing in the store.
- Nothing queries them, so a database may keep them as one string. `@softistx/janus-oauth-mongo` stores a canonical JSON string (`canonicalAuthorizationDetails(details)`, exported from `@softistx/janus-oauth`), because a detail's keys collide with MongoDB's field rules; a stored value that does not parse is a `TypeError` naming the store, never the value.

A store that rebuilds records field by field must carry them: dropping them would turn a transaction-scoped grant into a broader one. The conformance cases `requests.authorizationDetailsRoundTrip`, `codes.authorizationDetailsRoundTrip`, `grants.authorizationDetailsRoundTrip`, `tokens.authorizationDetailsRoundTrip`, `tokens.rotateAuthorizationDetails`, `device.authorizationDetailsDecision` and `clients.authorizationDetailsTypesRoundTrip` fail such a store first. **A third-party store must pass them.**

### Authentication hints on a request

The pending request record carries four optional members from `/authorize` and `/par`: `acrValues` (an ordered list), `maxAge` (seconds), `prompt` (a list) and `loginHint`. **Absent means not given**, never `null` or `[]`. A store that rebuilds records field by field must carry them, and answer them as written from `findAuthorizationRequest` and `consumeAuthorizationRequest`: the conformance case `requests.authenticationHintsRoundTrip` checks it. `@softistx/janus-oauth-mongo` persists them; run `syncMongoOAuth` to update its validators.

### Delegated tokens and the actor

A [token exchange](token-exchange.md) stores an access token under the subject token's grant, issued to the exchanging client, with an optional `actor`:

```ts
interface OAuthTokenActor {
	readonly sub: string; // a user id, or the client id when the client itself acts
	readonly clientId?: string; // absent means unknown, never null
}
// OAuthAccessTokenRecord.actor?: OAuthTokenActor, absent for a token that is not delegated
```

A store must keep `actor` as written, absent when not given, **never `null`**; one that drops it makes introspection and `principal.actor` report an impersonation (the conformance case `tokens.actor`; MongoDB needs the field in the validator). A refresh token has no actor.

Because such a token's `clientId` is not its grant's, a grant listing by client does not show it, so `revokeClientGrants` must also revoke the access tokens whose own `clientId` is the client (the conformance case `grants.revokeClientForeign`). **A third-party store must pass both.** The grant types the store accepts for a client now include `urn:ietf:params:oauth:grant-type:token-exchange`: a validator or a column enum must allow it.

### Client credentials fields and the synthetic grant

A client record may carry two optional string arrays for the [client credentials grant](client-credentials.md): `allowedScopes` and `defaultScopes`. The store keeps them as written: the order, an empty list (`[]`) and an absent field (`undefined`) apart (the conformance case `clients.credentialScopesRoundTrip`). **A third-party store must pass it**, and a store with a column list or a validator must accept both fields and the `client_credentials` value in `grantTypes`.

A client-only token is stored like any access token, under a grant whose `userId` is the client's own id (`userId === clientId`), one per client and resource, with no refresh row. No port method changes: `upsertGrant`, `insertAccessToken` and the revocation methods serve it, so revoking the client or the grant closes the token.

### Undoing an approval (optional capability)

`oauth.grants.undoApproval` needs two methods, **both or neither**
(`OAuthApprovalUndo`); `assertOAuthStore` refuses one alone.

| Method | Does |
| --- | --- |
| `withdrawApproval(by, grantId, at)` | Closes the approval `by` names (`{ codeHash }` or `{ deviceCodeHash }`) of that grant: deletes an unconsumed code, or sets an approved, unconsumed device authorization to `denied`. Answers `'withdrawn'` (also for one already `denied`); `'spent'` for one of that grant it cannot withdraw (consumed, or still `pending`), left as it is; `'absent'` only when it holds no such record. Atomic against `consumeOAuthCode` and `pollDeviceAuthorization` |
| `restoreGrant(left, previous, at)` | **One conditional write**: when the grant `left.id` belongs to `left.userId`, stands, and holds exactly `left`'s `scopes`, `updatedAt`, `bound` and `authorizationDetails` (an absent one must be absent), writes `previous` in their place, removing what `previous` has not; with `previous: null`, sets `revokedAt` to `at`. Answers whether it wrote |

`approve` and `approveDevice` also call `restoreGrant` when they consent over a
standing grant: `left` is the grant as they read it. A consent that keeps the
grant open passes the new state as `previous`, in place of `upsertGrant`; one
that narrows it passes `previous: null`, then calls `revokeGrant` to sweep its
tokens, so the mark `restoreGrant` set must already be readable.

Never read the grant and then write it: a consent between the two would be
overwritten. Scopes compare in order, details as their canonical JSON.

The conformance cases of the `grants` group run when the store has the methods,
and are skipped without them.

### Tolerating a spent refresh token (optional capability)

[`lifetimes.refreshReuseGrace`](refresh-and-grants.md#a-grace-for-concurrent-refreshes)
needs one method more (`OAuthRefreshReuse`). A store without it keeps working
while the grace is off; with the grace set, `createOAuthServer` throws a
`TypeError` ([troubleshooting](../troubleshooting.md#typeerror-createoauthserver-)).

```ts
claimRefreshReuse?(tokenHash: SecretHash, limit: number): Promise<boolean>;
```

It counts one tolerated use of a spent refresh token and answers `true`. It
answers `false`, counting nothing, when `limit` uses are already counted, or the
token is absent, not rotated or revoked. **One conditional update on the token's
record, never a read then a write**: of concurrent calls, exactly as many as
`limit` leaves answer `true`. In SQL:

```sql
UPDATE refresh_tokens SET tolerated_uses = COALESCE(tolerated_uses, 0) + 1
WHERE token_hash = ? AND rotated_at IS NOT NULL AND revoked_at IS NULL
  AND COALESCE(tolerated_uses, 0) < ?  -- true when one row changed
```

- A record stored before the counter existed counts as 0: nothing to migrate
  beyond adding the column or field.
- The count is not part of the record `findRefreshToken` answers. It goes with
  the record when it is deleted.
- An outage throws, as everywhere in the port.

The conformance cases are `tokens.claimReuse*` and
`outage.claimRefreshReuse`, skipped without the method.

### Revoking one chain (optional capability)

Revoking a refresh token ends only the tokens of its
[chain](refresh-and-grants.md#what-a-chain-is) when the store has one method
more (`OAuthChainRevocation`). Without it, the whole grant is revoked.

Both token records carry `chainId?: string`, set by the server at the code or
device exchange (a UUIDv7 whose time is the sign-in's) and inherited by what
comes of it. **Keep it on every write** (`insertAccessToken`,
`insertRefreshToken`, `rotateRefreshToken`) **and answer it back verbatim** on
`find*`. Absent means a token stored before chains existed, and revoking such a
refresh token revokes the whole grant: leave the key out, never answer `null`.
The server does not check what you kept: a rotation that drops it takes the new
tokens out of reach of their sign-in's revocation. The conformance cases check
every write.

```ts
revokeTokenChain?(
  chain: { grantId: string; chainId?: string },
  at: Date,
): Promise<{ accessTokens: number; refreshTokens: number; standing: number }>;
```

- It revokes every open access and refresh token of `grantId` with exactly this
  `chainId`, and never the grant. An absent `chainId` matches only records
  without one, not every record of the grant.
- Refresh tokens first, then access tokens, repeating until a pass revokes
  nothing (bounded), so a rotation running alongside is caught.
- `standing` counts the grant's tokens of **any** chain that are neither
  revoked, nor rotated, nor lapsed at `at`.
- It answers the counts it revoked; calling it again answers zeros.
- An outage throws, as everywhere in the port.

In SQL:

```sql
ALTER TABLE access_tokens ADD COLUMN chain_id text;
ALTER TABLE refresh_tokens ADD COLUMN chain_id text;
UPDATE refresh_tokens SET revoked_at = ?
WHERE grant_id = ? AND chain_id IS NOT DISTINCT FROM ? AND revoked_at IS NULL;
```

The conformance cases are `tokens.chain*` and `outage.revokeTokenChain`,
skipped without the method.

### Device authorizations (optional capability)

The device grant ([Device authorization](device.md)) stores a pending request until a user decides it. A store implements **all four methods or none** (a run-time check: the methods are optional in the type) of `OAuthDeviceAuthorizations`; `assertOAuthStore` refuses some, and `createOAuthServer({ deviceAuthorization })` throws a `TypeError` over a store with none ([troubleshooting](../troubleshooting.md#typeerror-createoauthserver-deviceauthorization-needs-a-store-with-the-oauthdeviceauthorizations-capability-insertdeviceauthorization-finddeviceauthorization-decidedeviceauthorization-polldeviceauthorization)).

| Method | Does |
| --- | --- |
| `insertDeviceAuthorization(record)` | Stores a `pending` record; `false`, writing nothing, when the `userCodeHash` or `deviceCodeHash` is taken (the server draws another user code) |
| `findDeviceAuthorization(userCodeHash)` | The record verbatim whatever its status or expiry, or `null` |
| `decideDeviceAuthorization(userCodeHash, decision, now)` | Atomic: sets the decision of a `pending`, unlapsed record and answers it; otherwise writes nothing and answers `null`. Of concurrent calls exactly one wins. It stores the scopes it is given: the server checks the subset rule |
| `pollDeviceAuthorization(deviceCodeHash, now, expect)` | One atomic poll: `absent` (also for another client's or resource's code, writing nothing), `replayed`, `expired`, `denied`, `slow_down` (adds `OAUTH_DEVICE_SLOW_DOWN_MS`, 5 s, to the stored interval), `pending`, or `approved`, **once** |

```ts
type OAuthDevicePoll =
	| { status: 'pending' }
	| { status: 'slow_down'; intervalMs: number }
	| { status: 'approved'; authorization: OAuthDeviceAuthorizationRecord }
	| { status: 'denied' }
	| { status: 'expired' }
	| { status: 'replayed'; authorization: OAuthDeviceAuthorizationRecord }
	| { status: 'absent' };
```

Both codes are stored as `sha256` hashes (the user code normalised first, by the server), like every secret of the port. The order the poll checks things in, and the rest of each rule, is on the method's JSDoc and exercised by the `device` group of the conformance suite.

## Listing clients and a client's grants

Four methods are optional, for an admin console; the authorization flow never
calls them, and the memory and Mongo stores implement all four. A store that
has none keeps working, and `oauth.grants.listClients` and the other admin
calls then throw a `TypeError` naming the missing method.

```ts
const page = await store.listClients?.({ limit: 50 }); // { items, nextCursor }
const next = await store.listClients?.({ cursor: page?.nextCursor ?? undefined });
await store.countClients?.({ source: 'registered' }); // how many; every client without a source

await store.listClientGrants?.('client-a', { limit: 50 }); // standing and revoked, every user
await store.revokeClientGrants?.('client-a', new Date()); // how many grants this call revoked
```

- `countClients` answers how many clients the store holds (its partition, for
  a partitioned store), those of one `source` or all of them: one count
  instead of paging `listClients`, for a usage quota or a console's total.
  It counts what is stored, so a `metadata` client that lapsed counts until
  it is deleted. A `source` that is neither `'registered'` nor `'metadata'`
  is a `TypeError`, not a zero (`oauthClientCountSource(options)` applies the
  same rule in your own store and answers the source to filter on;
  `OAuthClientCountOptions` is the type of `options`).
- Pages are in id order; `nextCursor` is `null` after the last one. `limit`
  defaults to 50, is capped at 500, and a value that is not a positive
  integer is a `TypeError` (`oauthPageLimit` applies the same rule in your own
  store).
- `revokeClientGrants` revokes the client's standing grants **and** the
  access and refresh tokens they opened, grants first as in `revokeGrant`. A
  second call answers `0` but still sweeps tokens stored since. It does not
  delete the client.
- A client record carries `grantTypes` (`'authorization_code'`,
  `'refresh_token'`, `'urn:ietf:params:oauth:grant-type:device_code'`,
  `'urn:ietf:params:oauth:grant-type:token-exchange'`); absent
  means the first two. Dynamic registration and `createClient({ grantTypes })`
  record it. It is **enforced**: the authorization endpoint and the code,
  refresh and device grants refuse a client that does not list the grant
  (`unauthorized_client`), before anything is spent. An explicit list is taken
  as written (`['authorization_code']` cannot refresh). The device grant is
  never implied ([Device authorization](device.md#security)). The store must
  return the list exactly as written: `[]` stays `[]`, an absent list stays
  absent (the conformance case `clients.grantTypesRoundTrip`).
- A grant may have no refresh row. A client whose `grantTypes` leaves out `refresh_token` gets an access token alone from the code and device grants, so the store holds a grant with access tokens and no refresh token. The port does not change; revoking such a grant, and sweeping its lapsed access token, must work all the same (the conformance case `grants.accessOnly`). **A third-party store must pass it.**
- A client record also carries `backchannelLogoutUri` (an `https:` string) and `backchannelLogoutSessionRequired` (a boolean), both absent when never set (the conformance case `clients.backchannelLogoutRoundTrip`). **A third-party store must pass it**, and a store with a column list or a validator must accept both fields.
- A client record also carries `postLogoutRedirectUris` (a list of strings, absent when never set); the store keeps a list, an empty list and absent apart (the conformance case `clients.postLogoutRedirectUrisRoundTrip`). **A third-party store must pass it**, and a store with a column list or a validator must accept the field.
- A client record also carries `requirePushedAuthorizationRequests` (a boolean, absent when never set); the store keeps `true`, `false` and absent apart (the conformance case `clients.requirePushedAuthorizationRequestsRoundTrip`). A store with a column list or a validator must accept it.
- A store that constrains `grantTypes` itself (a validator, a column enum) must accept the device, token exchange and `client_credentials` values, or registering such a client fails in the store.
- With the device capability, `revokeGrant`, `revokeUserGrants`, `revokeClientGrants` and `revokeGrantsByResource` (not under `dryRun`) also set `status: 'denied'` on the approved, unconsumed device authorizations they cover, by grant, user, client or resource (a later poll answers `denied`, never `replayed`). `revokeGrant` takes `options.spare`, the user-code hash of the approval being given, which is left unspent. `deleteUserGrants` and `deleteExpiredOAuthRecords` delete device authorizations too.
- A store that implements any of the three must keep their rules; the
  conformance suite tries them on a store that has them.

## Cleaning up

`deleteExpiredOAuthRecords(before)` is optional: it deletes requests, codes, device authorizations,
tokens, clients and session tombstones whose expiry is at or before `before`, never grants. A
store with its own expiry does not implement it.

## The MongoDB store

`@softistx/janus-oauth-mongo` is the MongoDB adapter: `createMongoOAuth(db)` and the
`syncMongoOAuth(db)` deployment step. It needs a replica set, since a refresh
rotation is a transaction. It is a separate package, `@softistx/janus-oauth-mongo`.

## Writing an adapter

Implement `OAuthStore`, call `assertOAuthStore(store)` where it is wired (`OAUTH_STORE_METHODS` lists the methods it checks), and
run the suite against it. `revokeGrantsByResource` is required since 0.4.0: an adapter written before it must add it.

```ts
import { describe, it } from 'bun:test';
import { describeOAuthStores } from '@softistx/janus-oauth/conformance';

describeOAuthStores({
	name: 'my store',
	harness: {
		async open() {
			const store = await openMyStore(); // fresh and empty
			return {
				store,
				faults: { fail: (method) => makeMethodFailLikeMyDatabase(method) },
				close: () => closeMyStore(store),
			};
		},
	},
	runner: { describe, it },
});
```

The `faults` must make the **database** fail — revoke a permission, cut the
connection — and not wrap the store in a decorator that throws, which proves
the decorator. Without `faults`, the outage cases are skipped with a reason,
and the report says the outage rule is not proven for the adapter.
`skip: { 'caseId': 'reason' }` skips a case, with its reason reported.

Under vitest or jest with globals, `runner` may be left out. Under `bun test`
pass `{ describe, it }` from `bun:test`.
