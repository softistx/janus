# Roadmap

Where `@softistx/janus-kit` is heading. It shows a direction, not a commitment:
there are no dates here, and the only number is the version something shipped
in.

## Now

Nothing yet.

## Next

- **Social login** — the linked-accounts store wired with the others, so
  sign-in with Google, GitHub and Microsoft needs no extra setup beyond the
  provider keys. [#359](https://github.com/softistx/nxgt-janus/issues/359)

## Later

Nothing yet.

## Not planned

- **Running migrations, or `syncMongoAdapter`.** Janus's tables are created
  by your drizzle-kit migrations, as your own are, and its collections by
  `syncMongoAdapter` where you deploy: both need rights the application's
  user should not hold. The kit checks, and creates nothing.
- **Building `janus()` or `permissions()` from configuration keys.** You write
  them, in `auth` and `access`, so their types are inferred where you wrote
  them.
- **Node.** The kit opens PostgreSQL over Bun's `SQL` and Redis over Bun's
  `RedisClient`. On Node, wire the adapters yourself.

## Shipped

- **Moved to `@softistx` on GitHub Packages** (next minor) — formerly
  the `@nxgt` scope on npm; same names under the new scope, published privately.

- **The first release, v0.1.0**: PostgreSQL through `@softistx/janus-drizzle`, at
  `@softistx/janus-kit/drizzle`, and MongoDB through `@softistx/janus-mongo`, at
  `@softistx/janus-kit/mongo`; sessions and one-time tokens in Redis through
  `@softistx/janus-redis`, telemetry through `@softistx/janus-telemetry`, a health
  check and a close.
