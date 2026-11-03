# Roadmap

Where `@nxgt/janus-oauth-mongo` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

- **The MongoDB store** — `createMongoOAuth` and `syncMongoOAuth`, passing the
  shared conformance suite. Not yet published; it ships with `@nxgt/janus-oauth`.

## Next

Nothing yet.

## Later

Nothing yet.

## Not planned

- **Standalone `mongod` without transactions.** A rotation is all or nothing,
  which takes a transaction; a fallback ordering of writes would leave a
  client locked out when the process died half-way.
- **Error classes of its own.** The store throws `@nxgt/janus`'s `StoreFailure`.

## Shipped

Nothing yet.
