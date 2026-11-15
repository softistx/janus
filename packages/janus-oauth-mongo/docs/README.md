# @softistx/janus-oauth-mongo — documentation

The [README](../README.md) shows the wiring in one example; these pages give
the detail. The words — grant, code, rotation, replay, reuse — are
`@softistx/janus-oauth`'s, defined in
[its index](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-oauth/docs/README.md#words).

| Page | Read it when |
| --- | --- |
| [Wiring the store to MongoDB](guide/wiring.md) | You pass the store to `createOAuthServer()`, create the collections and indexes with `syncMongoOAuth`, choose TTL graces, need to know what MongoDB must be, want to know how each method stays atomic, wire the encrypted signing-key store (`createMongoSigningKeys`), or the DPoP replay cache (`createMongoDPoPReplayCache`) |
| [Partitions](guide/partitions.md) | You keep several issuers in one database with `createMongoOAuth(db, { partition })`: the layout, the sync, and the migration of an existing deployment |
| [Troubleshooting](troubleshooting.md) | You have an error message and want its cause and its fix |
| [Roadmap](roadmap.md) | You want to know what is coming and what is deliberately not planned |
