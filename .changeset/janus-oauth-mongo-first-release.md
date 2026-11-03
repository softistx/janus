---
"@nxgt/janus-oauth-mongo": minor
---

The first release: the MongoDB store for `@nxgt/janus-oauth` on `@nxgt/mongo`. `createMongoOAuth(db)` implements the `OAuthStore` port with single-document atomic spends of codes and refresh tokens and a transaction for rotation; `syncMongoOAuth(db)` creates the collections, validators and TTL indexes. It passes the `@nxgt/janus-oauth/conformance` suite against a real `mongod`, outages included. Needs a replica set or sharded cluster.
