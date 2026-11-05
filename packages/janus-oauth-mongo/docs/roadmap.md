# Roadmap

Where `@softistx/janus-oauth-mongo` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

- **Packages move to a private registry under the @softistx scope** — the
  `@nxgt/janus*` packages become `@softistx/janus*`, published on GitHub
  Packages; the versions on npm are deprecated and point to the new name.
  Consumers change the import scope and add the registry to their install
  configuration. [#358](https://github.com/softistx/nxgt-janus/issues/358)

## Next

Nothing yet.

## Later

Nothing yet.

## Not planned

- **Standalone `mongod` without transactions.** A rotation is all or nothing,
  which takes a transaction; a fallback ordering of writes would leave a
  client locked out when the process died half-way.
- **Error classes of its own.** The store throws `@softistx/janus`'s `StoreFailure`.

## Shipped

Newest first; from the first release on, the package's CHANGELOG holds every one.

- **Moved to `@softistx` on GitHub Packages** (next minor) — formerly
  the `@nxgt` scope on npm; same names under the new scope, published privately.

- **The first release, v0.1.0.** `createMongoOAuth` and `syncMongoOAuth`, passing the shared conformance suite against a real `mongod`, with atomic spends and a transactional refresh rotation.
