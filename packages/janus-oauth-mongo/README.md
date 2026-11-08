# @softistx/janus-oauth-mongo

The MongoDB store for [`@softistx/janus-oauth`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus-oauth),
on [`@softistx/mongo`](https://github.com/softistx/nxgt-data/blob/develop/packages/mongo/README.md): the clients,
pending authorization requests, codes, grants and hashed tokens of your
OAuth authorization server, in the database your application already runs.

It implements the `OAuthStore` port and passes the
`@softistx/janus-oauth/conformance` suite against a real `mongod`, outages
included, on every CI run.

## Install

The package is private on GitHub Packages. Point the scope at it in `bunfig.toml`
(`GITHUB_TOKEN` is a `read:packages` token: your `gh auth token` locally, the org
secret `PACKAGES_TOKEN` in CI, see
[Installing from GitHub Packages](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/troubleshooting.md#installing-from-github-packages)):

```toml
[install.scopes]
"@softistx" = { url = "https://npm.pkg.github.com/", token = "$GITHUB_TOKEN" }
```

```sh
bun add @softistx/janus-oauth-mongo @softistx/janus-oauth @softistx/janus @softistx/mongo mongodb zod
bun add -d typescript        # 6 or 7
```

Every peer is required: `@softistx/janus-oauth`, whose port it implements;
`@softistx/janus`, whose `StoreFailure` it throws (a peer, so `instanceof` holds
in your code); `@softistx/mongo` (`>=0.27.0 <1`), `mongodb` (7.x) and `zod`
(4.x), the libraries the application already opened its connection with.

MongoDB must be a **replica set or a sharded cluster**: refresh-token
rotation is a transaction. See [the wiring page](docs/guide/wiring.md#what-mongodb-must-be).

## Usage

```ts
import { createOAuthServer } from '@softistx/janus-oauth';
import { createMongoOAuth, syncMongoOAuth } from '@softistx/janus-oauth-mongo';
import { connectMongo } from '@softistx/mongo';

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
- `revokeGrantsByResource` revokes the standing grants and tokens of a resource
  (or of every other one) with `updateMany`, or counts them with `dryRun`; a
  second call changes nothing.
- `upsertGrant` keeps the existing grant's `id` and `createdAt`.

Details, the sync options and failures are in the [documentation](docs/README.md); an error message is looked up in [troubleshooting](docs/troubleshooting.md). The server it plugs into is wired end to end in [An MCP server, end to end](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-oauth/docs/guide/oauth.md).

## API

| Export | What it is |
| --- | --- |
| `createMongoOAuth(db)` | The `OAuthStore` of `@softistx/janus-oauth` over one `Db`: pass it as `store` to `createOAuthServer` |
| `syncMongoOAuth(db, options?)` | The deployment step: the six collections, their validators and indexes. Answers a `SyncReport` per collection and sends nothing the second time |
| `oauthClients`, `oauthRequests`, `oauthCodes`, `oauthGrants`, `oauthAccessTokens`, `oauthRefreshTokens`, `oauthCollections` | The collection definitions, for `@softistx/mongo`'s own `syncAll` |
| `CODE_GRACE_SECONDS`, `CLIENT_GRACE_SECONDS` | How long a lapsed code and a lapsed metadata client stay before the TTL monitor drops them: 24 hours |

To sync them with the rest of your collections, import the package before your own `syncAll`: importing registers the six collections.

```ts
import '@softistx/janus-oauth-mongo'; // registers oauthCollections
import { syncAll } from '@softistx/mongo';

await syncAll(db); // yours and the six OAuth collections, in one deployment step
```

## Traps

**MongoDB must be a replica set or a sharded cluster.** A refresh-token
rotation is a transaction; on a standalone `mongod` it fails the first time a
client refreshes, not at wiring.

**Sync is a deployment step.** `syncMongoOAuth` needs the `dbAdmin` role and runs
before the first request, never per request. Without it the collections have no
validators, no TTL index and no unique index on a grant's `(userId, clientId,
resource)`, and the store still starts: two concurrent approvals could then
write two grants. Or let your own `syncAll(db)` do it, as above.

**A TTL index is hygiene, not expiry.** MongoDB's monitor runs about every minute,
so a lapsed record can be read for that long; the server compares `expiresAt`
itself. A metadata client stays 24 hours past `expiresAt`, and a failed refetch is
`invalid_client`, never an answer from the stale copy.

**Grants never expire.** They are what a user allowed, and only a revocation or
`deleteUserGrants` removes one; there is no `deleteExpiredOAuthRecords`.

**A secret is never in the database.** Every `_id` of a code or a token is its
`sha256`; a dump cannot be replayed, and a record cannot be turned back into a
token.

## Documentation

- [Guides](docs/README.md) — wiring, what the database holds, atomicity
- [Troubleshooting](docs/troubleshooting.md) — by the message you see
- [Roadmap](docs/roadmap.md) — what is next, and what is not planned

## Type safety, counted

**Five plausible mistakes, five refused at compile time.**
`test/types/refusals.ts` holds one `@ts-expect-error` per mistake, beside the
wiring that must keep compiling (`createMongoOAuth(db)` as the `store` of
`createOAuthServer`, `syncMongoOAuth(db)`): a `MongoClient` where a `Db` is
wanted, for the store and for the sync, no database at all, reading collections
off the store, and a connection URI instead of a `Db`.

## Licence

MIT
