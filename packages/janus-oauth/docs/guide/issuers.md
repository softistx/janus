# Several issuers in one process

One process can be the authorization server of several tenants, each with its
own issuer, store, keys and policies, chosen per request (from the host, say).
`createOAuthIssuers()` resolves the request's issuer, builds that issuer's
`OAuthServer` once and keeps it in an in-process cache.

```ts
import { createOAuthIssuers } from '@softistx/janus-oauth';

const issuers = createOAuthIssuers({
	// Cheap: a lookup of plain data (cache it yourself, in Redis for instance).
	resolve: (request) => tenants.byHost(request.headers.get('host') ?? ''), // { issuer, version, ... } | null
	// Expensive: the options of createOAuthServer. Runs on a miss or a new version.
	build: (tenant) => ({
		auth,
		store: createMongoOAuth(db, { partition: tenant.issuer }),
		issuer: tenant.issuer,
		resources: tenant.resources,
		accessTokens: { format: 'jwt', keys: createMongoSigningKeys(db, { encryptionKey, partition: tenant.issuer }) },
	}),
	endpoints: { consentUrl: '/consent' }, // for handle()
	cache: { max: 100, idle: '1h' },
});

app.all('/*', (c) => issuers.handle(c.req.raw)); // metadata, authorize, token, register, revoke...
```

## What `resolve` answers

`{ issuer, version }`, plus whatever else `build` needs (a tenant id, its
resources). Both are strings.

- `issuer` is the cache key, and `build` must answer options with that same
  `issuer`, or the request rejects with a `TypeError`.
- `version` is any string that changes whenever the issuer's configuration
  does (an `updatedAt`, a revision number). The cached server is kept while the
  resolved version is the same and rebuilt when it differs.
- `null` means "no such issuer": `handle` answers `404`, `serverFor` answers
  `null`.
- A failure (the directory is down) rejects. It is never read as `null`.

Janus reads no forwarded header: `resolve` reads the `Host` header, or
whatever your proxy sets that you trust.

## The three methods

| Method | Does |
| --- | --- |
| `handle(request)` | Resolves the issuer, then routes the request to that issuer's `createOAuthEndpoints()` routes by method and path. `404` when `resolve` answered `null` or no route matches. Present only when the `endpoints` option is given (`consentUrl` at least, or a function of the resolved issuer): the type has no `handle` otherwise |
| `serverFor(request)` | The request's `OAuthServer`, or `null`. Use it where you call the server yourself: the consent screen, `authenticate` in the API |
| `evict(issuer)` | Drops one issuer's server so the next request builds it again. An unknown issuer does nothing |

```ts
// the consent route of a tenant
const oauth = await issuers.serverFor(request);
if (oauth === null) return new Response(null, { status: 404 });
const consent = await oauth.consent(request, requestId);
```

## The cache

- **Key** is the issuer. Entries are kept least-recently-used first out, past
  `cache.max` (default `100`).
- **Idle**: an entry not used for `cache.idle` (default `'1h'`) is dropped. There
  is no timer; the check happens at the next lookup. Pass `clock` (a
  `fixedClock()` in a spec) to move time.
- **Concurrent misses share one build.** Ten requests for a new issuer call
  `build` once, and all ten wait for it.
- **A failed build is not kept.** A `build` that threw is asked again by the next
  request. A build that fails late never removes a newer entry for the same issuer.
- The cache is in this process. With several processes each builds its own, and a
  new `version` reaches each one on its next request.
- While a new version rolls out across processes, `resolve` may alternate between `v1` and `v2`, and each flip rebuilds. An older version arriving after a newer one replaces it: make `resolve` answer one version at a time.
- A rebuilt server replaces the old one; a request that already holds the old
  one finishes with it.

## Isolation

Every issuer gets the store, keys and options `build` answers; nothing is shared
unless you share it. Give each issuer its **own** store, or a partition of one
(`createMongoOAuth(db, { partition })`,
[partitions](../../../janus-oauth-mongo/docs/guide/partitions.md)), so a client,
a code, a token or a grant of one issuer does not exist for another. The
specs run two issuers on separate stores and check that a code, an access token
and a client of A are refused on B.

## GraphQL

The consent screen's resolvers (see also [GraphQL](graphql.md)) take a function that picks the server of each
request:

```ts
oauthResolvers({
	oauth: async (ctx) => {
		const server = await issuers.serverFor(ctx.request);
		if (server === null) throw new Error('unknown issuer');
		return server;
	},
});
```

It is called once per field resolved, after the viewer is known to be signed in,
and a rejection rejects the field. Passing a plain server still works.

## Traps

- `resolve` runs on every request: keep it to a lookup. Do not build options there.
- Change `version` whenever the issuer's configuration changes, or the old server
  keeps answering until it is evicted or idle.
- `build` must answer the resolved `issuer` (a `TypeError` otherwise).
- A spoofed `Host` picks another tenant's server: `resolve` should read the host
  your proxy sets, and refuse hosts it does not know (answer `null`).
- Share a `store` between issuers only on purpose: a code minted for A is
  redeemable on B if both read the same one.
- Each issuer needs a store object of its own: `build` answering a store that already serves another issuer is a `TypeError`.
- Without `endpoints` there is no `handle`; `serverFor` and `evict` are always there.

## Tracing every issuer

`instrument` wraps each issuer's server once, when it is built, and `serverFor`
and `handle` use the wrapped one. With `@softistx/janus-telemetry`:

```ts
import { instrumentOAuth } from '@softistx/janus-telemetry';

createOAuthIssuers({
	resolve,
	build,
	endpoints,
	instrument: (server) => instrumentOAuth(server),
});
```

**Trap.** `build`'s `issuer` is checked on the server before it is wrapped; a
wrapper must answer a server of the same issuer.
