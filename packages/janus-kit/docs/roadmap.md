# Roadmap

Where `@nxgt/janus-kit` is heading. It shows a direction, not a commitment:
there are no dates here, and the only number is the version something shipped
in.

## Now

- **Packages move to a private registry under the @softistx scope** — the
  `@nxgt/janus*` packages become `@softistx/janus*`, published on GitHub
  Packages; the versions on npm are deprecated and point to the new name.
  Consumers change the import scope and add the registry to their install
  configuration. [#358](https://github.com/softistx/nxgt-janus/issues/358)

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

- **The first release, v0.1.0**: PostgreSQL through `@nxgt/janus-drizzle`, at
  `@nxgt/janus-kit/drizzle`, and MongoDB through `@nxgt/janus-mongo`, at
  `@nxgt/janus-kit/mongo`; sessions and one-time tokens in Redis through
  `@nxgt/janus-redis`, telemetry through `@nxgt/janus-telemetry`, a health
  check and a close.
