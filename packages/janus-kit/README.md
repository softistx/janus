# @softistx/janus-kit

[`@softistx/janus`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus) wired in one call:
users and permissions in PostgreSQL through
[`@softistx/janus-drizzle`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus-drizzle) or in MongoDB through
[`@softistx/janus-mongo`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus-mongo), sessions and one-time tokens in
Redis through [`@softistx/janus-redis`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus-redis), telemetry, a health check
and a close.

```ts
import { janus, scryptHasher } from '@softistx/janus';
import { defineModel, permissions } from '@softistx/janus/permissions';
import { connectKit, defineConfig } from '@softistx/janus-kit/drizzle';
import { z } from 'zod';

export const kit = await connectKit(
  defineConfig({
    postgres: { url: process.env.JANUS_DATABASE_URL! }, // Janus's own database
    redis: { url: process.env.REDIS_URL! },             // optional: sessions and tokens
    telemetry: true,                                    // optional: @softistx/janus-telemetry
    auth: (adapters) =>
      janus({
        user: z.object({ email: z.email(), name: z.string() }),
        password: { login: 'email' },
        hasher: scryptHasher(),
        ...adapters, // { store, relations }
      }),
    access: ({ relations, auth }) =>
      permissions({
        model: defineModel({
          subjects: auth.types,
          types: {
            document: {
              related: { owners: ['user'], viewers: ['user'] },
              permits: { view: ['owners', 'viewers'] },
            },
          },
        }),
        store: relations,
      }),
  }),
);

const current = await kit.auth.authenticate(request); // null when signed out
if (current) await kit.access.can(current.user, 'view', { type: 'document', id: 'd1' });
const health = await kit.ping(); // { ok, postgres, redis } — never throws
await kit.close();
```

**You still write `janus()` and `permissions()`**, in the two functions, so
every type they infer is inferred where you wrote them: `kit.auth.signIn`
takes your login field, `kit.access.can` your permissions. The kit hands them
the stores, opens and closes the connections, and checks at startup what
would otherwise fail at the first sign-in.

> **0.x.** A minor version may still change the surface; the changelog says how.

## Install

The package is public on npmjs. The owner's own applications still install it from their registry `npm.softistx.com`, with the scope pointed at it
in `bunfig.toml` (`NPM_REGISTRY_TOKEN` is the registry's read token, the org
secret `NPM_REGISTRY_TOKEN` in CI, see
[Installing `@softistx` packages](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/troubleshooting.md#installing-softistx-packages)):

```toml
[install.scopes]
"@softistx" = { url = "https://npm.softistx.com/", token = "$NPM_REGISTRY_TOKEN" }
```

```sh
bun add @softistx/janus-kit @softistx/janus @softistx/redis zod
bun add @softistx/janus-drizzle @softistx/drizzle drizzle-orm   # for @softistx/janus-kit/drizzle
bun add @softistx/janus-mongo @softistx/mongo mongodb           # for @softistx/janus-kit/mongo
bun add @softistx/janus-telemetry @softistx/telemetry           # only for telemetry: true
bun add -d @types/bun                                   # the kit's types name Bun's RedisOptions
```

Required peers, whichever subpath:
- `@softistx/janus`;
- `@softistx/redis` `>=0.14.0 <1`, and `zod` 4 which it requires, even with
  sessions in the database: the kit's types name its connection;
- `typescript` 6 or 7.

Peers of `@softistx/janus-kit/drizzle` — optional in `package.json`, so an
application on another subpath does not install them, but required by this
one:
- `@softistx/janus-drizzle`: your schema file imports `defineJanusTables` from it
  to create the tables, and the kit's stores must query the same definition;
- `@softistx/drizzle` `>=0.8.0 <1` and `drizzle-orm` 1.0 (from `1.0.0-rc.4`), for
  PostgreSQL.

Peers of `@softistx/janus-kit/mongo`, optional in the same way:
- `@softistx/janus-mongo`: `syncMongoAdapter` creates the collections, and the
  kit's stores must query the same definitions;
- `@softistx/mongo` `>=0.27.0 <1` and `mongodb` 7.

The `@softistx/*` floors are tested, not claimed: in the Floors job, on every CI
run, the kit's mongo specs and its typecheck run on `@softistx/mongo` 0.27.0, and
its whole suite and typecheck on `@softistx/redis` 0.14.0, `@softistx/drizzle` 0.8.0
and `@softistx/telemetry` 0.3.0.

`@softistx/janus-telemetry` is an optional peer, loaded only when `telemetry` is
`true`; it requires `@softistx/telemetry` `>=0.3.0 <1` as its own peer. `@softistx/janus-redis` is a dependency: your code never imports it.

It runs on **Bun** only: the kit opens PostgreSQL over Bun's `SQL` and Redis
over Bun's `RedisClient`. It needs PostgreSQL 15 or later, or MongoDB as a
replica set, and Redis 7.0 or later. Like `@softistx/janus`, it expects `"moduleResolution": "bundler"`.

## Subpaths

**One kit, one subpath per database.** The package has **no root entry**, so
the import names the database: `import … from '@softistx/janus-kit'` fails with
`TS2307`. Redis, telemetry, `ping` and `close` are the same whichever subpath
you use.

| Subpath | Database | The database key | What `connectKit` checks |
| --- | --- | --- | --- |
| `@softistx/janus-kit/drizzle` | PostgreSQL, through `@softistx/janus-drizzle` | `postgres` | Janus's five required tables exist (`social_links` and `passkeys` are opt-in: checked only when `postgres.tables` defines them; `api_keys` is checked only with `apiKeys: true`; `invitations` is never checked, the kit wires no invitation store) |
| `@softistx/janus-kit/mongo` | MongoDB, through `@softistx/janus-mongo` | `mongo` | Janus's six collections and their indexes exist (`socialLinks` and `passkeys` are opt-in in use, but synced with the rest; `apiKeys` is checked only with `apiKeys: true`); any other difference is a warning |

On MongoDB, the example above changes in its first lines only:

```ts
import { connectKit, defineConfig } from '@softistx/janus-kit/mongo';

export const kit = await connectKit(
  defineConfig({
    mongo: { url: process.env.JANUS_MONGO_URL! }, // mongodb://…/janus — the path names the database
    redis: { url: process.env.REDIS_URL! },
    auth: (adapters) => janus({ /* … */ ...adapters }),
  }),
);
kit.db; // the Db; (await kit.ping()).mongo
```

## API

Both subpaths export the same names; they differ in the database key and
what `db` is.

| Export | What it is |
| --- | --- |
| `defineConfig(config)` | Checks the configuration and answers it, frozen. It connects to nothing and reads no environment variable. What is wrong throws a `TypeError` here, where the application starts. |
| `connectKit(config)` | Checks the configuration again, opens the database and Redis, checks Janus's tables or collections, builds `auth` and `access`, and answers the kit. Fails with an `Error` naming what to do — a `TypeError` for a URL it cannot read — after closing what it opened. |
| `Kit` | What `connectKit` answers: `auth`; `access` when configured; `db`, the Drizzle instance or the MongoDB `Db`; `redis`, the connection or `undefined`; `ping(options?)`; `close()`; and `[Symbol.asyncDispose]`. |
| `KitConfig`, `RedisConfig`, and `PostgresConfig` from `/drizzle` or `MongoConfig` from `/mongo` | The configuration's types. |
| `Adapters`, `AccessWiring` | What `auth` and `access` are given: `{ store, relations }` (plus `apiKeyStore` with `apiKeys: true`), and `{ relations, auth }`. |
| `KitApiKeyStore` | The type of `adapters.apiKeyStore`: an `ApiKeyStore` with the `bound`, `userBound` and `expiryNotice` capabilities. |
| `Health`, `PingResult` | What `ping` answers: `{ ok, postgres, redis? }` or `{ ok, mongo, redis? }`, each `{ ok: true, latencyMs }` or `{ ok: false, error }`. |

## The configuration

| Key | | |
| --- | --- | --- |
| `postgres` | required on `/drizzle` | `{ url }` of Janus's database, a `postgres://` or `postgresql://` URL, which the kit opens and closes; or `{ db }`, a Drizzle instance you opened, **never closed** by the kit. `tables`: what your schema file exports, when the tables are in a PostgreSQL schema of their own. |
| `mongo` | required on `/mongo` | `{ url, clientOptions? }` of Janus's database, a `mongodb://` or `mongodb+srv://` URL whose path names the database, which the kit opens with `serverSelectionTimeoutMS: 5_000` and closes; or `{ db }`, a `Db` you opened, **never closed** by the kit. |
| `redis` | optional | `{ url, prefix?, clientOptions? }`, which the kit opens with `enableOfflineQueue: false` and closes; or `{ connection, prefix? }`, which it never closes. Absent, sessions and tokens stay in the database. |
| `telemetry` | optional | `true` wraps `auth` with `instrumentJanus` and `access` with `instrumentPermissions`. |
| `apiKeys` | optional | `true` opts in to API keys, on both subpaths: the kit checks their table (`api_keys`) or collection (`apiKeys` and its indexes) and hands `auth` the store as `adapters.apiKeyStore`. Absent, nothing API-key related is checked, created or required. |
| `auth` | required | `(adapters) => janus({ …, ...adapters })`; with `apiKeys: true`, also `apiKeys: { store: adapters.apiKeyStore, prefix, lifetimes }`. |
| `access` | optional | `({ relations, auth }) => permissions({ model, store: relations })`. Absent, the kit has no `access`, and `kit.access` does not compile. |

`adapters` is `{ store, relations }`: users from the database, sessions and
tokens from Redis when it is wired, and the relation store, so deleting a user
deletes every tuple naming them. With `apiKeys: true` it also holds
`apiKeyStore`, which you give to `janus()` yourself, since the prefix and the
lifetimes are yours:

```ts
const kit = await connectKit(
  defineConfig({
    postgres: { url: process.env.JANUS_DATABASE_URL! },
    apiKeys: true,
    auth: (adapters) =>
      janus({
        user, password: { login: 'email' }, hasher: scryptHasher(),
        ...adapters,
        apiKeys: { store: adapters.apiKeyStore, prefix: 'sl_', lifetimes: ['30d', '90d'] },
      }),
  }),
);
```

[The configuration guide](docs/guide/configuration.md)
has each key in detail.

## Traps

- **Versions copied from GitHub Packages treat the optional peers as required.** Their package document has no `peerDependenciesMeta` ([details](docs/troubleshooting.md#optional-peers-are-installed-as-required)), so Bun installs `@softistx/drizzle`, `@softistx/mongo`, `@softistx/janus-drizzle`, `@softistx/janus-mongo`, `@softistx/janus-telemetry`, `drizzle-orm` and `mongodb` even when you do not use them. `bun install --omit=peer` skips them, but it also skips the required peers: add those back with `bun add @softistx/janus @softistx/redis typescript`, plus the database stack you use: `@softistx/drizzle @softistx/janus-drizzle drizzle-orm` for PostgreSQL, or `@softistx/mongo @softistx/janus-mongo mongodb` for MongoDB (and `@softistx/janus-telemetry` if you use it).
- **Social login needs its store created first.** On MongoDB the kit refuses
  to start until `syncMongoAdapter(db)` has created `socialLinks`. On
  PostgreSQL it wires `social_links` only when `postgres.tables` defines it
  (typed as `DrizzleAdapterOptions['tables']`); without it social login is off.
- **Passkeys need their store created first.** The same holds for the optional
  `passkeys` slot: on MongoDB the kit refuses to start until
  `syncMongoAdapter(db)` has created `passkeys`; on PostgreSQL it wires
  `passkeys` only when `postgres.tables` defines it, and the migration (with the
  `tokens_kind` check admitting `passkeyRegistration`) is applied first.
- **API keys are opt-in, and need their store created first.** With
  `apiKeys: true` the kit refuses to start until the `api_keys` table is
  migrated (PostgreSQL; `postgres.tables` must define `apiKeys`) or
  `syncMongoApiKeys(db)` has created the `apiKeys` collection and its indexes
  (MongoDB). Without the option none of this is checked, even when the table
  or collection exists.
- **Janus's tables come from your migrations.** `connectKit` checks that the
  five required ones (`users`, `logins`, `sessions`, `tokens`, `relations`)
  exist, and `social_links` and `passkeys` too when `postgres.tables` defines
  them (both are opt-in), and refuses to start otherwise, naming them. Create them with
  drizzle-kit, from `defineJanusTables()`, as
  [`@softistx/janus-drizzle`'s guide](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-drizzle/docs/guide/database.md)
  shows.
- **In a PostgreSQL schema of their own, pass `postgres.tables`.** Without it,
  the kit looks for, and the stores query, `users` in the connection's
  `search_path`: `public`, where your application may have a `users` of its
  own.
- **Janus's collections come from `syncMongoAdapter`**, a deployment step.
  `connectKit` compares them with `@softistx/janus-mongo`'s definitions, writing
  nothing. A missing collection or index refuses to start: MongoDB would
  create a missing collection on the first write **without the unique index
  on logins**. A validator, an option or an index's options that differ only warn
  (`JANUS_KIT_COLLECTIONS_DRIFTED`), so a rollback still starts.
- **`kit.auth.collectExpired()` answers `UNSUPPORTED` on `/mongo`**: a TTL
  index removes lapsed sessions and tokens there. Schedule it on PostgreSQL
  only, where it deletes both.
- **A MongoDB URL without a database in its path uses `test`**, the driver's
  default. Name Janus's database in the URL: `mongodb://…/janus`.
- **A MongoDB that does not answer fails after 5 seconds**, measured: the
  kit's `serverSelectionTimeoutMS`, where the driver's own is 30. A request
  during a replica-set election can fail rather than wait; pass
  `clientOptions: { serverSelectionTimeoutMS }` to wait longer.
- **A Redis that is down at startup takes about 31 seconds to fail**, measured:
  Bun's client retries its first connection. At run time the kit's
  `enableOfflineQueue: false` makes an outage fail at once.
- **What you hand in, you close.** A `db` or a `connection` from the
  configuration is left open by `kit.close()`.
- **`@softistx/mongo` shares one client per URL**, as `@softistx/redis` does below:
  connecting to Janus's MongoDB URL elsewhere with other options is refused.
- **`@softistx/redis` shares one client per URL.** If your application connects
  to the same Redis URL with other options, `connectRedis` refuses the
  second. Give Janus its own URL, another database number for instance, or
  pass `{ connection }`.

## Documentation

- [Guides](docs/README.md): every key of the configuration, the health check,
  and closing
- [Troubleshooting](docs/troubleshooting.md): look up the error message you see
- [Roadmap](docs/roadmap.md): what is next, and what is not planned

## Type safety, counted

Twenty plausible mistakes are refused by the compiler, each with a
`@ts-expect-error` case: twelve in `test/types/kit.ts`, over PostgreSQL,
- `kit.access` on a kit configured without `access`;
- a user type `auth` does not have;
- a permission the model does not have;
- both `postgres.url` and `postgres.db`;
- both `redis.url` and `redis.connection`;
- `redis.clientOptions` beside a `connection` already open;
- `postgres.schema` instead of the tables built in it;
- a configuration without `auth`;
- `postgres` with neither `url` nor `db`;
- `telemetry` as a string, as an environment variable reads;
- `adapters.apiKeyStore` without `apiKeys: true`;
- `adapters.apiKeyStore` with `apiKeys` only known to be a boolean;

and eight in `test/types/mongo.ts`, over MongoDB:
- `kit.access` on a kit configured without `access`;
- `ping()`'s `postgres` on a MongoDB kit, which answers `mongo`;
- both `mongo.url` and `mongo.db`;
- `mongo.clientOptions` beside a `Db` whose client is already open;
- the `postgres` key given to the MongoDB kit;
- `mongo` with neither `url` nor `db`;
- `adapters.apiKeyStore` without `apiKeys: true`;
- `adapters.apiKeyStore` with `apiKeys` only known to be a boolean.

## Licence

MIT
