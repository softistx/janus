# Back-channel logout

[OpenID Connect Back-Channel Logout 1.0](https://openid.net/specs/openid-connect-backchannel-1_0.html)
lets the provider tell a client, server to server, that a user's session ended.
The provider signs a **logout token** and POSTs it to the client's
`backchannel_logout_uri`; the client then ends its own session. It is off until
you pass the option. Front-channel logout and session management stay out of
scope.

```ts
import { createOidcProvider } from '@softistx/janus-oidc';

// claims, oauth, user, session and audit stand for your own code
const oidc = createOidcProvider({
	claims,
	backchannelLogout: {}, // the defaults; every member is optional
});

// when a user signs out, or a session is revoked
const results = await oidc.backchannelLogout(oauth, {
	subject: user.id, // the `sub` of the ID Tokens
	sid: session.id, // the janus session id the ID Tokens carry as `sid` (optional)
	clientIds: ['app-a', 'app-b'], // the clients that hold a session of this user
});
for (const result of results) {
	if (result.outcome === 'failed') audit('backchannel-failed', result);
}
```

| Option | Default | Meaning |
| --- | --- | --- |
| `fetch` | address-guarded | The transport, `(url, init) => Promise<Response>`. The default resolves the host, refuses private, loopback and link-local addresses and connects only to the addresses it checked (`createGuardedFetch` from `@softistx/janus-oauth`). Inject one to test or to go through a proxy. |
| `allowPrivateAddresses` | `false` | `true` opts in to the bare global `fetch` with no address check, for a private network where every URI is trusted. Ignored when `fetch` is given. |
| `timeout` | `'5s'` | How long one attempt may take. |
| `retries` | `2` (max `5`) | Attempts after the first when the client's server fails. `0` makes one attempt. |
| `retryDelay` | `'1s'` | The pause before the first retry, doubled for each next one. |
| `tokenLifetime` | `'2m'` (max `'10m'`) | How long a logout token is valid. |
| `concurrency` | `8` (1 to 64) | How many clients are sent a token at the same time. |
| `now` | system clock | The clock for the tokens' `iat` and `exp`. |

A server with `registration: { dynamic: 'open' }` lets a registrant name any `https:` host, so the default transport refuses the addresses a registrant could use to reach your network. A bad value is a `TypeError` when the provider is made.

The types are exported: `OidcBackchannelLogoutOptions` (the option),
`OidcBackchannelLogoutRequest` (the call's argument), `OidcBackchannelLogoutResult`
(one per client) and `OidcBackchannelLogoutSkip` (the `reason` of a skip).

## Registering the URI

A client registers `backchannel_logout_uri` and, optionally,
`backchannel_logout_session_required` (default `false`): on the record
(`backchannelLogoutUri`, `backchannelLogoutSessionRequired`), with
`createClient`, or in dynamic registration. The URI is `https:` only, absolute,
without a fragment or credentials. With `dynamic: { redirectUris: [...] }`
(restricted mode) it must be on the origin of one of the listed redirect URIs.
A client metadata document (a URL `client_id`) **ignores** both fields: the
provider would otherwise POST to an address any third party chose.

## The address guard

The URI comes from a client registration, so the default transport is
`createGuardedFetch()` from `@softistx/janus-oauth`: it requires `https:`,
resolves the host once, refuses the whole name when any address is private,
loopback, link-local or otherwise not public (`isPublicAddress`), and then
connects only to the addresses it checked, so a second DNS answer cannot send
the token elsewhere. A refusal is a transport error: the client's result is
`failed` with `error: 'blocked'`. A refused address, host or port is final (one
attempt); a name that does not resolve may be a passing DNS failure, so it is
retried like a network error and reported as `blocked` once the attempts are used up.

To route through a proxy, or to test, inject your own `fetch`; to keep the guard
with another resolver or transport, build one:

```ts
import { createGuardedFetch } from '@softistx/janus-oauth';

// myResolver stands for your own `(hostname) => Promise<string[]>`
createOidcProvider({
	claims,
	backchannelLogout: { fetch: createGuardedFetch({ resolve: myResolver }) },
});
```

`backchannelLogout: { allowPrivateAddresses: true }` switches the guard off. Use
it only where every `backchannel_logout_uri` is trusted (no dynamic
registration, a private network).

## The logout token

A JWT with `typ: logout+jwt`, signed with the issuer's current signing key and
claims `iss`, `aud` (the client), `iat`, `exp` (2 minutes), `jti`, `events`
(`http://schemas.openid.net/event/backchannel-logout`) and `sub` and/or `sid`.
A client that registered `backchannel_logout_session_required` expects a `sid` that matches its ID Token's. This package's ID Tokens carry the `sid` of the approval (the janus session id of the `Authenticated` passed to `approve`, or the `sid` you gave it), and discovery publishes `backchannel_logout_session_supported`; pass the same `sid` here, or such a client is skipped. It never carries a `nonce`. The body is `logout_token=<jwt>`,
`application/x-www-form-urlencoded`, with `Cache-Control: no-store`.

The provider keeps no sessions, so the application says which clients to tell
(`clientIds`). This package's ID Token hook puts the approval's `sid` in the ID Tokens it
issues (the janus session id when `approve` got the `Authenticated`), so the
`sid` you pass matches the one the client holds. An approval made with a bare
user has no `sid`; the token then carries `sub` alone and ends every session of
the user at the client.

To name the clients of one session, ask the OAuth store, which knows the grants
whose tokens were issued under that `sid` (the memory and MongoDB stores of
`@softistx/janus-oauth` implement `listGrantsBySid`; a store of your own may
not, so check for it):

```ts
// store, oauth, oidc, session, user and knownClientIdsOf stand for your own code
if (store.listGrantsBySid === undefined) {
	// No capability: a subject-only token (no `sid`) to the clients your own
	// records name for this user; clients that require a `sid` are skipped.
	await oidc.backchannelLogout(oauth, {
		subject: user.id,
		clientIds: knownClientIdsOf(user),
	});
} else {
	const held = await store.listGrantsBySid(session.id, new Date());
	await oidc.backchannelLogout(oauth, {
		subject: user.id,
		sid: session.id,
		clientIds: [...new Set(held.map((grant) => grant.clientId))],
	});
}
```

Only grants with a standing token qualify, so a client whose tokens were all
revoked or expired is not told. With `@softistx/janus-oauth-mongo`, run
`syncMongoOAuth(db)` after upgrading: it creates the `sid` index this query uses.

## Results

Clients are tried `concurrency` at a time (8 by default). The worst case per client is `retries` retries with a doubling pause (about 31 s of waiting at `retries: 5`) plus one timeout per attempt; with many clients, the total is that worst case times the number of waves. `tokenLifetime` is capped at 10 minutes. `error` is a fixed word, never a raw message or a URI: `network`, `timeout`, `status <n>` (a final or last HTTP status), `store` (the store's `client()` threw), `signing`, `invalid uri` or `blocked` (the address guard refused the URI: final for a refused address, host or port, retried for a DNS failure).

One entry per distinct client id, in order, never a throw for one client:

| `outcome` | `reason` / fields |
| --- | --- |
| `delivered` | a 2xx answer; `attempts`, `status` |
| `failed` | a network error, a timeout, a 5xx, 408 or 429 after the retries, or a final 4xx or redirect; the store's `client()` throwing; a URI the guard refused (`blocked`); or a stored URI that is not `https:` (0 attempts); `attempts`, `status` or `error` |
| `skipped` | `unknownClient`, `noUri` (no `backchannel_logout_uri`) or `sidRequired` |

A 4xx and a 3xx are final (a redirect is never followed). Only a transport
failure, a timeout, a 5xx, a 408 and a 429 are retried.

Calling it without the option is a `TypeError`, and so is a server whose signing keys it cannot find: it takes them from the `tokenResponse` hook made for the issuer in this process, or from `request.keys`. With no current signing key the promise rejects with `NoSigningKeyError` (run `rotateSigningKeys` at startup and from a schedule; see [troubleshooting](../troubleshooting.md#createoidcprovider-no-current-signing-key)). A bad request (an empty `subject` or `sid`, `clientIds` not a list of ids) is a `TypeError` (`backchannelLogout: subject must be the non-empty id of the user`, `backchannelLogout: sid must be a non-empty string`, `backchannelLogout: clientIds must be a list of client ids`).

## Several issuers

With `createOAuthIssuers`, call it once per issuer: pass that issuer's own
`OAuthServer` (or any object with `issuer` and `client()`), and its signing keys
as `keys` when this process never called `tokenResponse` for it (a background job
after a restart):

```ts
// serverOfTenantA, keysOfTenantA and clientIds stand for your own code
await oidc.backchannelLogout(serverOfTenantA, {
	subject: user.id,
	clientIds,
	keys: keysOfTenantA,
});
```

## Discovery

With the option, discovery publishes `backchannel_logout_supported: true` and
`backchannel_logout_session_supported: true`: the ID Tokens carry the `sid` of the
janus session the user approved in (the one `backchannelLogout({ sid })` is given).
