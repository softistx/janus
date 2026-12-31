# Refresh, revocation and grants

After the code exchange the client holds an access token (1 h) and a refresh
token. This page covers what happens next: rotating the refresh token,
revoking tokens, and the user's list of what they allowed. Like the rest of
the server these are methods you call from your own routes.

## Refresh tokens

`exchangeCode()` answers `refresh_token` beside `access_token`. The client
trades it at the token endpoint:

```ts
// POST /token, grant_type=refresh_token
try {
	const body = new URLSearchParams(await request.text());
	return Response.json(await oauth.exchange(body)); // by grant_type
} catch (error) {
	if (error instanceof OAuthError) return Response.json(error.toJSON(), { status: error.status });
	throw error;
}
```

`exchange(params)` picks `exchangeCode` or `exchangeRefreshToken` by
`grant_type`; any other value is `unsupported_grant_type`. The refresh request
carries `grant_type=refresh_token`, `refresh_token` and `client_id`, and
optionally `resource` (the [token's own](#resource-on-refresh), else
`invalid_target`) and `scope` (a subset of what the token carries, else
`invalid_scope`). Only the new **access** token is narrowed to it (RFC 6749
§6); the new refresh token keeps the scopes of the one it replaces, so the
client can later ask for them again. Both are capped by the scopes the user's
grant still allows.

`authorization_details` ([RFC 9396](authorization-details.md#refresh)) follows
the same rule: a subset of the details the token holds narrows the access
token, the rotated refresh token keeps them all, and a value outside them is
`invalid_authorization_details` without spending the token.

### `resource` on refresh

Omit `resource`, or send the one the token was issued for. One other form is
accepted: that resource with a query added, for a client that refreshes with
its configured address (`https://api.example.com/mcp?item=1` for a token of
`https://api.example.com/mcp`). Everything before the first `?` must be the
resource character for character: no case folding, default port, dot segment,
percent-decoding or trailing slash is normalised, and a `#` anywhere is
refused. A resource that has a query of its own accepts only itself. A value
your `resources` lists on its own is that resource, never the held one. The
query must be written as a URL parser writes it: printable ASCII with no space,
`"`, `<` or `>`, and two hex digits after every `%`.

The query changes nothing that is issued: the tokens and their audience stay
for the resource already held. `/authorize` and the code exchange still take
the exact resource.

### A client's `grantTypes`

The refresh grant is open only to a client that may use it: its `grantTypes`
lists `refresh_token`, or it has no list (then `authorization_code` and
`refresh_token`). Otherwise the answer is `unauthorized_client` ("this client
is not registered for the refresh token grant"), checked before the token is
looked up, so nothing is rotated or spent. The same holds for the code grant
and `/authorize` (`authorization_code`) and the device grant. An explicit list
is taken as written: `['authorization_code']` or a device client's
`[DEVICE_GRANT]` cannot refresh, so it is not given a refresh token either:
the code and device grants answer an access token alone. The answer has no
`refresh_token` key (never `null`, RFC 6749 §5.1), no refresh row is stored,
and the `tokenResponse` hook sees `tokens.refreshToken: null`. A client with no
list, and a request with no known client, still receive one.

```ts
// client.grantTypes = ['authorization_code']
const tokens = await oauth.exchange(body);
// { access_token, token_type, expires_in, scope }   no refresh_token
```

**Keeping a refresh token.** List `'refresh_token'` beside the grant:
`grantTypes: ['authorization_code', 'refresh_token']`, or
`[DEVICE_GRANT, 'refresh_token']` for a device that refreshes. Tokens already
issued to a client without the grant are not revoked: they expire, and the
refresh grant already refuses them with `unauthorized_client`.

**Migrating an existing client.** A client with an explicit list that lacks
`refresh_token` and that refreshes must list it (else it gets no refresh token
at its next sign-in):

```ts
const client = await store.findClient(id);
if (client?.grantTypes !== undefined && !client.grantTypes.includes('refresh_token'))
	await store.upsertClient({ ...client, grantTypes: [...client.grantTypes, 'refresh_token'] });
```

It only touches clients with an explicit list; a client with no list is unchanged. A stored `[]` or `['refresh_token']` has no usable grant: set `['authorization_code', 'refresh_token']` on it instead, or clear `grantTypes`.

For the Mongo store, once, on both collections, in this order (a stored `[]` or
`['refresh_token']`, which `createClient` and registration accepted before, now
loses every grant):

```js
// 1. Stored lists that could use no grant ([] or ['refresh_token']): give them the default grants
//    (or $unset grantTypes to return to the default).
for (const name of ['oauthClients', 'oauthPartitionedClients'])
	db[name].updateMany(
		{ grantTypes: { $exists: true, $nin: ['authorization_code', 'urn:ietf:params:oauth:grant-type:device_code'] } },
		{ $addToSet: { grantTypes: { $each: ['authorization_code', 'refresh_token'] } } },
	);
// 2. Explicit lists that lack refresh_token: add it.
for (const name of ['oauthClients', 'oauthPartitionedClients'])
	db[name].updateMany(
		{ grantTypes: { $exists: true, $ne: [], $nin: ['refresh_token'] } },
		{ $addToSet: { grantTypes: 'refresh_token' } },
	);
```

### Rotation and reuse

Every refresh **rotates**: the old refresh token is spent and the answer holds
a new access token and a new refresh token. Rotation is atomic in the store, so
two concurrent requests with one token rotate it once
([unless a grace is set](#a-grace-for-concurrent-refreshes)).

A spent refresh token presented again is a stolen token or a client that lost
its answer; the server cannot tell which, so it **revokes the whole grant** and
every token of it (RFC 9700 §4.14) and answers `invalid_grant` (but see
[the grace](#a-grace-for-concurrent-refreshes), off by default). The user is
asked again by the next authorization. The legitimate client's newest token
goes with the grant. This holds whatever the grant holds: a replay revokes a
grant whose stored details cannot be read too.

A request that names the wrong client, resource or scope is refused before the
token is touched: it spends nothing. A revoked grant and a deactivated or
deleted user are `invalid_grant`.

### A grace for concurrent refreshes

A client that refreshes twice at once with one token (two tabs, two processes
sharing one session, two instances of one back end serving side by side during a
rolling deploy) loses its grant: the second request is a reuse.
`lifetimes.refreshReuseGrace` tolerates it for a short time after the token was
spent. It is off unless you set it:

```ts
const oauth = createOAuthServer({
	// ...
	lifetimes: { refreshReuseGrace: '5s' },
});
```

**The cost: a stolen token used inside the window is not detected.** Whoever
holds a copy of the token and uses it inside the window gets a chain of their
own, which can last until `refreshTokenMax`. Neither side then presents a spent
token again, so later reuse detection no longer exposes that copy. Revoking the
grant ends every chain.

So set the smallest window that covers the client's real races, a few seconds
(`'60s'` is the most the server accepts), and watch the tolerated
[events](events.md). First check whether the client can instead send one refresh
at a time.

**At most 20 uses of one spent token are tolerated.** The next one inside the
window is a plain reuse: the grant and every chain are revoked, and the event
carries no `tolerated`. The limit is fixed, not an option. The store counts the
uses ([`claimRefreshReuse`](store.md#tolerating-a-spent-refresh-token-optional-capability));
`createMemoryOAuthStore()` and `@softistx/janus-oauth-mongo` implement it (with
Mongo, [sync the collections](https://github.com/softistx/janus/blob/develop/packages/janus-oauth-mongo/docs/guide/wiring.md)
before turning the grace on). Over a store without the method,
`createOAuthServer` throws a `TypeError` when the grace is set.

The count is per spent token, not per grant: each new chain's own tokens, once
rotated, get 20 of their own. That gives a holder no more access than one chain
does (the same scopes, the same absolute cap, one grant to revoke), but it costs
storage, so rate-limit the token endpoint.

- **What it answers.** A new access token and a new refresh token in the same
  grant, with the spent token's scopes, refresh token DPoP binding (if it has
  one), session, OpenID fields and absolute cap. The access token is bound to
  the key of the request's own proof. The pair the rotation gave stays valid
  too.
- **One DPoP key per instance.** A confidential client's refresh token is not
  bound to a key, so two instances of one back end serving side by side during a
  rolling deploy are both served even when each signs with its own key: each
  gets an access token bound to the key of its own proof, and the new refresh
  tokens stay unbound. Each still needs the client secret and, where DPoP is
  required, a proof. A public client's refresh token is bound: another key is
  refused, inside the window too.
- **The window** counts from the moment the presented token was rotated, the
  edge included. A tolerated use does not move it, and it can be used more than
  once inside it, up to 20 times. Across processes, a clock a little behind the one that
  rotated still counts as inside, by at most the window.
- **Everything else still refuses**: client authentication, another client's
  token, the resource, the DPoP proof and key, scopes and authorization
  details, a revoked grant, an ended session, a deactivated or deleted user.
  Such a request issues nothing, revokes nothing and reports no reuse.
- **After it**, or for a spent token that has itself expired, a reuse revokes
  the grant as without the option, the tolerated pairs included. So does an
  older token of the chain whose own window has passed.
- **It is still reported**: `oauth.refresh.reused` with `tolerated: true`, one
  per tolerated request ([events](events.md)).

### Lifetimes

| | Default | Means |
| --- | --- | --- |
| `lifetimes.refreshToken` | `'30d'` | Sliding: each rotation sets the new token's expiry 30 days ahead |
| `lifetimes.refreshTokenMax` | `'90d'` | The cap: counted from the first token of the chain (the code exchange), no rotation goes past it |
| `lifetimes.refreshReuseGrace` | off | How long after a rotation the spent token may be shown again without revoking the grant, at most 20 times ([the cost](#a-grace-for-concurrent-refreshes)); at most `'60s'`. Needs a store with `claimRefreshReuse` |

A client that stays away longer than the sliding window, or keeps going for
the whole cap, has to ask the user again. `refreshTokenMax` below
`refreshToken`, a `refreshReuseGrace` above 60 s, or one set over a store without
`claimRefreshReuse`, is a `TypeError` at wiring time.

## Revocation (RFC 7009)

```ts
// POST /revoke
await oauth.revoke(new URLSearchParams(await request.text())); // token=...&client_id=...
return new Response(null, { status: 200 });
```

The parameters are `token` and `client_id` (both required), and
`token_type_hint` (accepted, ignored: both kinds are looked up). Without a
`token` or a `client_id`, `OAuthError` (`invalid_request`). The client names itself
because that is the only proof of who asks: a public client with `client_id`, a
`client_secret_basic` client with its secret in the Basic header (else
`invalid_client`; see [Client authentication](client-authentication.md)). A
bare token holder cannot revoke a grant without naming its client.

- **It is idempotent and says nothing about which tokens exist**: an unknown,
  lapsed, already revoked token is a success, and so is a token of a client
  other than the `client_id` given (nothing is revoked).
- **An access token revokes only itself.** The client still holds its refresh
  token and may get a new access token.
- **A refresh token revokes its chain**: every access and refresh token born
  of the same sign-in (below). The user's other sign-ins to the same client and
  resource keep their tokens.

### What a chain is

A **chain** is what one exchange of an authorization code (or one device
exchange) gave: its tokens, their rotations, the pairs a
[tolerated reuse](#a-grace-for-concurrent-refreshes) issued, and the tokens
exchanged from them. Every sign-in under one grant starts its own chain.

A user signed in on two devices holds two chains under one grant. Signing out on
one revokes its refresh token: that device's tokens stop, the other's go on.
The same holds for a client that revokes the refresh token it is replacing after
a new sign-in: the tokens just issued stand. RFC 7009 §2.1 asks that the access
tokens of the same authorization grant are invalidated too, read here as the
code that was exchanged.

The grant itself is revoked too once no token of it stands (live and unspent)
and it was not consented again since that sign-in, so a user's list of connected
applications does not keep an application with nothing left. A consent given
after the sign-in keeps the grant, however often its tokens rotated since: the
code of that consent may not be exchanged yet. The event is then
`oauth.grant.revoked` (`reason: 'token'`); otherwise `oauth.chain.revoked`, with
the `grantId` and the counts.

The consent and the sign-in are dated by the clock of the instance that handled
each. Clocks that differ between instances can leave a consent remembered with no
token on it, never a token. Two consents pending before either code is exchanged
are not told apart, and fail closed: revoking the chain of the first exchange
closes the grant, and the other code is refused. A store without `restoreGrant`
closes the grant unconditionally, even when a consent lands while the revocation
runs.

These still revoke the **whole grant**, every chain: a
[reused refresh token](#rotation-and-reuse), a replayed code or device code,
`oauth.grants.revoke` (and its user, client and object forms), and a consent
that narrows the grant. A spent token of a chain revoked here is refused with
`invalid_grant` and is not reported as a reuse: the other chains stand.

The store needs the optional
[`revokeTokenChain`](store.md#revoking-one-chain-optional-capability)
capability (the memory and MongoDB stores have it). Without it, revoking a
refresh token revokes the whole grant.

A refresh token issued before chains were recorded carries none, so its sign-in
cannot be told apart: revoking it revokes the **whole grant**, as before.
Revoking a later sign-in's token leaves those older tokens alone.

## Grants: what the user allowed

```ts
const grants = await oauth.grants.list(user); // standing grants, oldest first
// [{ id, clientId, clientName, resource, scopes, createdAt, updatedAt }]

await oauth.grants.revoke(user, grants[0].id); // true
await oauth.grants.revokeAll(user); // how many it revoked
```

A grant whose stored authorization details cannot be read (a record damaged or
written by something else than the store) is still listed, with
`authorizationDetails: []` and `detailsUnreadable: true`. Its empty list does
not mean it holds none: treat it as holding more than any grant you compare it
with, and offer to revoke it. The field is absent on every healthy grant.
Revoking works as for any grant and sends the same `oauth.grant.revoked` event.
Refresh, token checks that read the details and a new consent over it keep
failing until it is revoked. `listForClient` and `listBound` mark such a grant
the same way.

The admin side, for a console that lists every client and revokes by client
(needs a store with the optional listing methods, see the
[store guide](store.md)):

```ts
const clients = await oauth.grants.listClients({ limit: 50 }); // { items, nextCursor }
const used = await oauth.grants.countClients({ source: 'registered' }); // a number; every client without a source
const page = await oauth.grants.listForClient(clientId); // grants of every user, revoked ones too
// items: { id, userId, clientId, clientName, resource, scopes, createdAt, updatedAt, revokedAt }
await oauth.grants.revokeForClient(clientId); // standing grants and their tokens; how many grants
await oauth.deleteClient(clientId); // removes the client first, then the same sweep (exchanged tokens included)
// With only a store (an admin service, a migration), no server needed: same order, same sweep.
import { deleteClient } from '@softistx/janus-oauth';
await deleteClient(store, clientId, { now: new Date() });
```

Guard these behind your own admin check: they take no user.

`user` is anything with an `id`: the `Authenticated` your sign-in answers, or a
`janus` user.

- `list` answers the user's own grants that stand, with the client's name
  (`null` when the client was deleted).
- `revoke` revokes one grant and every token it opened. It answers `false`
  for a grant that does not exist **and** for one that belongs to someone else,
  so ids cannot be probed; `true` otherwise, also for a grant already revoked.
- `revokeAll` revokes every standing grant of the user and answers how many.
  Use it for "sign out of all connected applications", or after a password
  reset.

### Bound grants

A grant may be bound to the one object it acts in (a workspace, an
organization). The application names it and checks that the user may use it;
the server stores it on the grant and never enforces it.

```ts
const bound = { type: 'workspace', id: 'w-1' }; // type 1-64 characters, id 1-200, no NUL or lone surrogate

await oauth.approve(consent.signedIn, requestId, { scopes: ['read'], bound });

const who = await oauth.authenticate(request, { resource: mcp.resourceUrl });
who?.bound; // { type: 'workspace', id: 'w-1' } | null
who?.clientName; // string | null (one extra client read per call)

await oauth.grants.list(user, { bound }); // only the user's grants bound to it
await oauth.grants.revokeAllBound(user, bound); // the user leaves the object: how many grants
const page = await oauth.grants.listBound(bound, { limit: 50 }); // the object owner's view
// page.items: OAuthClientGrantView[] (any user, revoked ones too, oldest first); page.nextCursor
```

- `approve` throws a `TypeError` for a `bound` of the wrong shape (the request
  stays pending) and for a store without the optional `listBoundGrants`, which
  would drop it. `listBound` throws the same `TypeError` on such a store.
- There is still one grant per user, client and resource. Approving again with
  **another bound, or none, revokes the tokens the grant opened** and opens a
  new grant, as a narrower consent does; the same bound keeps them.
- `OAuthGrantView.authorizationDetails` and `OAuthClientGrantView.authorizationDetails` are the RFC 9396 details the last consent kept (`[]` for none), a copy of the stored ones.
- `OAuthGrantView.bound` and `OAuthClientGrantView.bound` are `null` for none.
  A `bound` of the wrong shape given to `list`, `revokeAllBound` or `listBound`
  matches nothing.

```ts
interface OAuthBound {
	readonly type: string;
	readonly id: string;
}
```

Revoking a grant takes effect at once: the store revokes the grant's tokens, and `authenticate` reads the token record.

## Undoing an approval

When your own work after `approve` fails (the record that goes with the consent
is not written, say), take back what that approval gave instead of revoking
everything the user had already granted.

`approve` and `approveDevice` answer a `receipt` for this:

```ts
const { redirectTo, receipt } = await oauth.approve(user, requestId, { scopes });
try {
  await recordConsent(user.id); // your own write
} catch (error) {
  await oauth.grants.undoApproval(user, receipt);
  throw error;
}
return redirect(redirectTo);
```

The receipt is plain JSON (ISO 8601 dates, hashes only): the grant as the
approval left it, the standing grant it wrote over (`null` when there was none,
or when a narrower or differently bound consent replaced it) and the hash of the
code, or device code, left to spend. Keep it on the server, as it is. Never send
it to a browser or to the client.

`undoApproval(user, receipt)` first withdraws the code (or turns the approved
device authorization into `denied`), then writes the grant in one conditional
write, and answers:

| Outcome | What stands now |
| --- | --- |
| `'restored'` | The grant holds what it held before the approval. Tokens issued before it keep working |
| `'revoked'` | The grant is revoked, with its tokens: the approval created it, or its code was spent already or lapsed (tokens do not record their approval, so revoking is the only way to close them) |
| `'changed'` | The grant was approved again since, and is left as it is. This approval's own code is withdrawn |
| `'gone'` | The grant is revoked or deleted already, or the receipt is another user's (nothing is written then) |

- Call it again after a failure: a `StoreFailure` means nothing is known to be
  done, and the same receipt finishes the work. A repeated call answers what
  stands.
- Several approvals of one grant are undone newest first. Undoing an older one
  while a newer one stands answers `'changed'`.
- A grant whose stored authorization details cannot be read is revoked and
  answers `'revoked'`, even for a stale receipt that a later approval has
  overtaken: whether it changed cannot be told.
- A receipt that is not one (or whose `previous` allows more than `left`) is a
  `TypeError` before any write, and so is a store without the optional `undo`
  capability ([store guide](store.md#undoing-an-approval-optional-capability)).
- Events: `oauth.grant.restored`, or `oauth.grant.revoked` with
  `reason: 'approval.undone'`, from the call that wrote ([events](events.md)).

One limit: an `approve` that throws partway answers no receipt.

A consent over a standing grant writes it, or closes it to narrow it, only as
it read it (`restoreGrant`), and reads it again when another write came first
(`approveDevice` refuses instead: its decision is already made). The `previous`
of a receipt is then the state it replaced, and a detail that an undo or a
revocation took meanwhile is not written back. Where the state cannot be told
(several lost writes in a row) the consent inherits no standing detail, sweeps
the grant's tokens, and `previous` is `null`, so the undo revokes. A code that was spent
leaves tokens, so undoing it revokes even when the grant is back at the earlier
state already. If a revocation commits but its reply is lost, the retry answers
`'gone'` and no event is emitted.

## Ending a session

A code, a device approval and every token born from them carry the `sid` of the
session that consented. A token exchanged from one of those access tokens carries
its `sid` too. When that session ends (a sign-out, a session revoked
by the user or by an operator), close what it holds:

```ts
const counts = await oauth.revokeSession(sid);
// { codes, deviceAuthorizations, accessTokens, refreshTokens }
```

It revokes the access and refresh tokens of that `sid`, exchanged ones
included, removes its unconsumed
codes and denies its approved device authorizations. It keeps the grants (the
user's consent) and every token of another session, even one that shares a
grant.

- **Requests in flight.** The store keeps a tombstone for the `sid` for 24 h,
  and every step that stores something with a `sid` (`approve`,
  `approveDevice`, a code or device exchange, a refresh, a token exchange) reads it after its own
  write. A request that was already running when the session ended takes back
  what it stored and is refused: `invalid_grant` `the session was ended` at the
  token endpoint, `invalid_request` with the same description from `approve`
  and `approveDevice`.
- **An approval refused that way** puts the grant back as it was, when the store
  has the `undo` capability (a grant that approval created is revoked); over a
  store without it the grant stays. A device approval is refused before the
  grant is written.
- **A spent refresh token of an ended session** is refused without revoking the
  grant, which the user's other sessions use. It is still reported:
  `oauth.refresh.reused` with `sessionEnded: true`, for as long as the `sid` is
  refused.
- Call it only for a session that is **over**: the `sid` is refused for 24 h,
  so a session that goes on could not use the authorization server.
- It needs a store with the optional `sessionRevocation` capability
  ([store guide](store.md#ending-a-session-optional-capability)). Without it
  `revokeSession` is a `TypeError` and every other call works as before.
- One event, `oauth.session.revoked`, with the `sid` and the counts
  ([events](events.md)).

What it does not reach:

- Tokens from the client credentials grant carry no `sid`: no user session is
  behind them.
- A replayed authorization code that was already consumed, or a device code
  polled again after it gave its tokens, still revokes the grant, even when its
  session has ended: the other sessions that share the grant lose their tokens.
- A JWT access token that a resource server checks offline is valid until its
  expiry. `authenticate` and introspection refuse it at once.
