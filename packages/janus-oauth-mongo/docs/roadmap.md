# Roadmap

Where `@softistx/janus-oauth-mongo` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

Nothing yet.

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

- **OpenID Connect fields** (next minor) — the collections persist the optional `nonce`, `authTime`, `amr` and `acr` of requests, codes and tokens, and a client's `tokenEndpointAuthMethod` and `secretHash`, for `@softistx/janus-oauth`'s OpenID Connect hooks. Optional in every schema: existing documents read back unchanged. [#502](https://github.com/softistx/nxgt-janus/issues/502), [#556](https://github.com/softistx/nxgt-janus/issues/556)
- **Partitions for several issuers** (next minor) — `createMongoOAuth(db, { partition })` keeps one store per issuer in one database, with partition-scoped keys and indexes in every collection; opt-in, and the default layout is unchanged. [#503](https://github.com/softistx/nxgt-janus/issues/503), [#555](https://github.com/softistx/nxgt-janus/issues/555)
- **Encrypted signing-key store** (next minor) — `createMongoSigningKeys(db, { encryptionKey })`, the `SigningKeyStore` for JWT access tokens, with the private JWKs encrypted at rest (AES-256-GCM). [#504](https://github.com/softistx/nxgt-janus/issues/504)

Newest first; from the first release on, the package's CHANGELOG holds every one.

- **Moved to `@softistx` on GitHub Packages** (next minor) — formerly
  the `@nxgt` scope on npm; same names under the new scope, published privately.

- **The first release, v0.1.0.** `createMongoOAuth` and `syncMongoOAuth`, passing the shared conformance suite against a real `mongod`, with atomic spends and a transactional refresh rotation.
