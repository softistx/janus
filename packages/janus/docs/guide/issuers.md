# Several issuers in one process

One process can serve several tenants (schools, clinics, brands), each with its
own `janus()` instance: its own store, user types, cookie name, mail and keys,
chosen per request (from the host, say). `createJanusIssuers()` resolves the
request's issuer, builds that issuer's instance once and keeps it in a bounded
in-process cache. A single-instance application does not need it, and `janus()`
behaves the same with or without it.

```ts
import { z } from 'zod';
import { createJanusIssuers, janus, scryptHasher } from '@softistx/janus';

const issuers = createJanusIssuers({
	// Cheap: a lookup of plain data (cache it yourself, in Redis for instance).
	resolve: (request) => tenants.byHost(request.headers.get('host') ?? ''), // { issuer, version, ... } | null
	// Expensive: runs on a miss or a new version, once for concurrent misses.
	build: (tenant) =>
		janus({
			user: z.object({ email: z.email() }),
			password: { login: 'email' },
			store: createMongoStores(db, { partition: tenant.issuer }), // your own store factory
			hasher: scryptHasher(),
			cookie: { name: `session_${tenant.issuer}` },
		}),
	cache: { max: 100, idle: '1h' }, // the defaults
});

app.use(async (c, next) => {
	const auth = await issuers.forRequest(c.req.raw);
	if (auth === null) return c.notFound(); // no such issuer
	c.set('auth', auth);
	await next();
});
```

`forRequest` hands back exactly what `build` answered, fully typed: the
instance is not widened, so `auth.signIn`, `auth.users` and the rest keep the
types of your configuration.

## What `resolve` answers

`{ issuer, version }`, plus whatever else `build` needs (a tenant id, its
settings). Both are strings, and the same shape `createOAuthIssuers()` of
`@softistx/janus-oauth` takes ([issuers](../../../janus-oauth/docs/guide/issuers.md)), so one lookup can feed both.

- `issuer` is the cache key.
- `version` is any string that changes whenever the issuer's configuration
  does (an `updatedAt`, a revision number). The cached instance is kept while the
  resolved version is the same and rebuilt when it differs.
- `null` means "no such issuer": `forRequest` answers `null`.
- A failure (the directory is down) rejects. It is never read as `null`, so an
  outage is not an absence.
- Anything else (an empty `issuer`, a non-string `version`) is a `TypeError`.

Janus reads no forwarded header: `resolve` reads the `Host` header, or whatever
your proxy sets that you trust, and answers `null` for hosts it does not know.

## The two methods

| Method | Does |
| --- | --- |
| `forRequest(request)` | The request's instance, built or cached, or `null` when `resolve` answered `null` |
| `evict(issuer)` | Drops one issuer's instance so the next request builds it again. An unknown issuer does nothing |

## The cache

- Entries are kept least-recently-used first out, past `cache.max` (default `100`).
- An entry not used for `cache.idle` (default `'1h'`) is dropped. There is no
  timer; the check happens at the next lookup. Pass `clock` (a `fixedClock()` in
  a spec) to move time.
- **Concurrent misses share one build.** Ten requests for a new issuer call
  `build` once, and all ten wait for it.
- **A failed build is not kept.** A `build` that threw is asked again by the next
  request.
- The cache is in this process. With several processes each builds its own, and
  a new `version` reaches each one on its next request.
- While a new version rolls out across processes, `resolve` may alternate between `v1` and `v2`, and each flip rebuilds: an older version arriving after a newer one replaces it. Make `resolve` answer one version at a time.
- A rebuilt instance replaces the old one; a request that already holds the old
  one finishes with it.
- Wrong options (`resolve` or `build` not a function, `cache.max` not a positive
  integer, `cache.idle` not a duration) are a `TypeError` when you call
  `createJanusIssuers`.

## Isolation

Every issuer gets the store and options `build` answers; nothing is shared unless
you share it. Give each issuer its **own** store, or a partition of one, so a
user, a session or a token of one issuer does not exist for another. A cookie
name per issuer keeps a browser that visits two tenants on one parent domain
from sending one's cookie to the other.

## Traps

- `resolve` runs on every request: keep it to a lookup. Do not build instances there.
- Change `version` whenever the issuer's configuration changes, or the old
  instance keeps answering until it is evicted or idle.
- A spoofed `Host` picks another tenant's instance: refuse hosts you do not know
  (answer `null`).
- Do not call `janus()` yourself per request: each call is a new instance with
  its own hashers and caches. This helper is the cache.
- Events registered on an instance (`events`) are registered once per build, so a
  rebuilt instance registers them again; do not keep per-instance state in the
  listener.

See also [Users](users.md), [Sessions](sessions.md) and
[the shared vocabulary](vocabulary.md) for `fixedClock` and durations.
