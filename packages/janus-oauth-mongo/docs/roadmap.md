# Roadmap

Where `@softistx/janus-oauth-mongo` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

- **Encrypted signing-key store** — `createMongoSigningKeys(db, { encryptionKey })`, the `SigningKeyStore` for JWT access tokens, with the private JWKs encrypted at rest (AES-256-GCM). [#504](https://github.com/softistx/nxgt-janus/issues/504)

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
