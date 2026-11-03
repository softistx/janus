# @nxgt/janus-oauth-mongo

The MongoDB store for [`@nxgt/janus-oauth`](https://www.npmjs.com/package/@nxgt/janus-oauth),
on [`@nxgt/mongo`](https://www.npmjs.com/package/@nxgt/mongo): the clients,
pending authorization requests, codes, grants and hashed tokens of your
OAuth authorization server, in the database your application already runs.

It implements the `OAuthStore` port and passes the
`@nxgt/janus-oauth/conformance` suite against a real `mongod`, outages
included, on every CI run.

## Install

```sh
bun add @nxgt/janus-oauth-mongo @nxgt/janus-oauth @nxgt/janus @nxgt/mongo mongodb zod
bun add -d typescript        # 6 or 7
```

Every peer is required: `@nxgt/janus-oauth`, whose port it implements;
`@nxgt/janus`, whose `StoreFailure` it throws (a peer, so `instanceof` holds
in your code); `@nxgt/mongo` (`>=0.17.0 <1`), `mongodb` (7.x) and `zod`
(4.x), the libraries the application already opened its connection with.

MongoDB must be a **replica set or a sharded cluster**: refresh-token
rotation is a transaction. See [the wiring page](docs/guide/wiring.md#what-mongodb-must-be).

## Usage

```ts
import { createOAuthServer } from '@nxgt/janus-oauth';
import { createMongoOAuth, syncMongoOAuth } from '@nxgt/janus-oauth-mongo';
import { connectMongo } from '@nxgt/mongo';

// MONGO_URI is yours and must point at a replica set; so are the issuer and the resource URL below.
const db = (await connectMongo(process.env.MONGO_URI ?? 'mongodb://localhost:27017')).db;

await syncMongoOAuth(db); // a deployment step: collections, validators, indexes

const oauth = createOAuthServer({
	auth, // your janus() instance
	store: createMongoOAuth(db),
	issuer: 'https://auth.example.com',
	resources: { 'https://api.example.com/mcp': { scopes: ['read'] } },
});
```

## What it holds

| Collection | Key (`_id`) | Dropped by the TTL monitor |
| --- | --- | --- |
| `oauthClients` | `client_id` | 24 h after `expiresAt` (a registered client has none and stays) |
| `oauthRequests` | request id | at `expiresAt` |
| `oauthCodes` | `sha256(code)` | 24 h after `expiresAt`, so a replay is still told from an unknown code |
| `oauthGrants` | grant id | never; unique on `(userId, clientId, resource)` |
| `oauthAccessTokens` | `sha256(token)` | at `expiresAt` |
| `oauthRefreshTokens` | `sha256(token)` | at `absoluteExpiresAt`, the 90-day chain cap |

No secret is stored, only hashes, and the hash is the unique `_id`.
**TTL indexes are storage hygiene, not the expiry**: MongoDB's monitor runs
about every 60 seconds, so a lapsed record can be read for a minute or more;
the server compares `expiresAt` on every read.

## Atomicity

- `consumeOAuthCode` and `rotateRefreshToken` decide the winner in one
  conditional write on one document; the loser is told `replayed` / `reused`.
- `rotateRefreshToken` also stores the new pair, all or nothing, in a transaction.
- `revokeGrant` is idempotent, keeps the first `revokedAt`, and revokes again
  the tokens stored since.
- `upsertGrant` keeps the existing grant's `id` and `createdAt`.

Details, the sync options and failures are in the [documentation](docs/README.md); an error message is looked up in [troubleshooting](docs/troubleshooting.md). The server it plugs into is wired end to end in [An MCP server, end to end](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-oauth/docs/guide/oauth.md).
