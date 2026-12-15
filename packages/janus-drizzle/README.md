# @softistx/janus-drizzle

The PostgreSQL adapter for [`@softistx/janus`](https://github.com/softistx/janus/tree/develop/packages/janus):
its identity stores (users, sessions and one-time tokens) and the relation
store of `@softistx/janus/permissions`, over one database. It works through your
[Drizzle](https://orm.drizzle.team) instance and uses
[`@softistx/drizzle`](https://github.com/softistx/nxgt-data/blob/develop/packages/drizzle/README.md) for
transactions and error translation.

It passes both `@softistx/janus/conformance` suites on a real PostgreSQL 17 and 15 —
over `node-postgres`, postgres.js and Bun's `SQL`, outages and concurrency
included — and on PGlite. `createDrizzleAdapter(db)`
returns both sides under the names `janus()` takes, so one spread wires them.
Each side also works alone, as in `@softistx/janus`: `createDrizzleStores` for
identities, `createDrizzleRelations` for permissions.

```ts
// src/janus/schema.ts — the file drizzle-kit reads
import { defineJanusTables } from '@softistx/janus-drizzle';

export const { users, logins, sessions, tokens, socialLinks, passkeys, relations } = defineJanusTables();
// an application that uses invitations or API keys destructures `invitations` and `apiKeys` too; the others never export or migrate them
```

```ts
import { janus, scryptHasher } from '@softistx/janus';
import { permissions } from '@softistx/janus/permissions';
import { createDrizzleAdapter } from '@softistx/janus-drizzle';
import { drizzle } from 'drizzle-orm/node-postgres';
import { model, User } from './model'; // your user schema and permission model

// Janus's own database: backed up and restored on its own
const db = drizzle(process.env.JANUS_DATABASE_URL ?? 'postgres://localhost:5432/janus');
const postgres = createDrizzleAdapter(db); // { store, relations }

export const auth = janus({
  user: User,
  password: { login: 'email' },
  hasher: scryptHasher(),
  ...postgres, // deleting a user deletes their tuples too
});

export const access = permissions({ model, store: postgres.relations });
```

`drizzle-kit generate` then writes the six tables into a migration, the same
way it writes your own. **Give them a database of their own**, as here, with a
drizzle-kit config of its own: `pg_dump` and `pg_restore` then back up and
restore Janus alone. Beside your tables in one database, put them in a
PostgreSQL schema of their own instead, exported with the tables and passed
to the adapter as `{ tables }`:
[Where the tables live](docs/guide/database.md) has both.

> **0.x.** A minor version may still change the surface; the changelog says how.

## Install

Public on npmjs:

```sh
bun add @softistx/janus-drizzle @softistx/janus @softistx/drizzle drizzle-orm
bun add pg   # the driver the example below uses — or postgres, or none on Bun's SQL
```

Every peer is required:
- `@softistx/janus`;
- `@softistx/drizzle`, `>=0.8.0 <1`;
- `drizzle-orm`, 1.0 (from `1.0.0-rc.4`);
- `typescript` 6 or 7.

The `@softistx/drizzle` floor is tested, not claimed: the package's specs and its
typecheck run on `@softistx/drizzle` 0.8.0 as well, in the Floors job, on every CI
run.

`@softistx/janus` is a **peer**, never a dependency. This package defines no error
class and throws the peer's own, so `instanceof StoreFailure` holds in your
code.

It needs **PostgreSQL 15 or later**, because the tuple constraint is
`unique nulls not distinct`.

Like `@softistx/janus`, it expects `"moduleResolution": "bundler"`. The
declarations import without extensions, so `nodenext` is not supported.

## API

| Export | What it is |
| --- | --- |
| `createDrizzleAdapter(db, options?)` | Returns `{ store, relations }`, both of the entries below, keyed as `janus()` takes them, so `janus({ …, ...postgres })` wires both. It connects to nothing and creates nothing. `options.tables` is what your schema file's `defineJanusTables(…)` returned. |
| `DrizzleAdapter` | The type of what `createDrizzleAdapter` returns. |
| `createDrizzleStores(db, options?)` | The `{ users, sessions, tokens, socialLinks, passkeys }` that `janus()` takes as `store` (`socialLinks` and `passkeys`, the optional slots of social sign-in and passkeys, are wired only when `options.tables.socialLinks` / `options.tables.passkeys` is passed: no table, no migration for an application without them). Implements all three optional methods: `sessions.deleteExpiredSessions`, `tokens.deleteExpiredTokens` and `users.findUsers`, so `auth.<type>.findMany(ids)` is one `inArray` statement. |
| `createDrizzleRelations(db, options?)` | The `RelationStore` that `permissions()` takes as `store`, and `janus()` takes as `relations`. |
| `createDrizzleInvitations(db, { tables })` | The `InvitationStore` of `janus({ invitations })`, over the opt-in `invitations` table (unique `code_hash`; a partial unique index on `(scope, email)` where `status = 'pending'`: one pending invitation per scope and address). A nullable `ref` column with an `(scope, ref, id)` index holds the application's opaque reference: **a migration is needed since 0.18** ([To 0.18](docs/guide/migrations.md#to-018-a-ref-on-invitations)), and since 0.19 for the nullable `revoked_by`, `resent_by` (who revoked and who last resent the invitation) and `type` (the user type it is for) columns ( [To 0.19](docs/guide/migrations.md#to-019-who-acted-on-an-invitation-and-its-user-type)) and for `invited_by` becoming nullable (an invitation issued with `invitedBy: null`, same section). Implements `findPendingInvitation` (served by the partial unique index, no migration) and `deleteExpiredInvitations`. An application without invitations exports and migrates no `invitations` table. |
| `createDrizzleApiKeys(db, { tables })` | The `ApiKeyStore` of `janus({ apiKeys })`, over the opt-in `api_keys` table, with the `bound`, `userBound` and `expiryNotice` capabilities and `deleteExpiredApiKeys`. Every conditional write is one statement. See [API keys](#api-keys). |
| `defineJanusTables(options?)` | The nine tables, `{ users, logins, sessions, tokens, socialLinks, passkeys, relations, invitations, apiKeys }`, as Drizzle tables. Export each from a schema file so your migrations create them. `{ phone: true }` adds the nullable `phone_verified_at` to `users`, for a user type with a `phone`: the stores over those tables keep `phoneVerifiedAt` (`users.phoneProof`), and `janus()` refuses a phone type over any others ([To 0.29](docs/guide/migrations.md#to-029-the-proof-of-a-phone-opt-in)). |
| `JanusTablesOptions` | `{ schema? }`: a `pgSchema(…)` to put the tables in. Absent, they are in the connection's `search_path`, `public` by default. |
| `DrizzleAdapterOptions` | `{ tables? }`: the tables the stores query. Absent, `defineJanusTables()`. Pass it whenever the tables are in a schema of their own. `socialLinks`, `passkeys`, `invitations` and `apiKeys` may be left out of it (`createDrizzleInvitations` alone requires `invitations`, `createDrizzleApiKeys` alone `apiKeys`). |
| `JanusTables` | The type of what `defineJanusTables` returns. |

`db` is any Drizzle PostgreSQL instance: `node-postgres`, `postgres.js`,
`bun-sql` or PGlite. A connection string, a raw driver client or a SQLite
Drizzle does not compile.

## Invitations

```ts
// src/janus/schema.ts: destructure `invitations` too, and drizzle-kit migrates the table
export const { users, logins, sessions, tokens, socialLinks, passkeys, relations, invitations } = defineJanusTables();
```

```ts
import { createDrizzleAdapter, createDrizzleInvitations } from '@softistx/janus-drizzle';
import * as tables from './janus/schema';

const postgres = createDrizzleAdapter(db, { tables });
const auth = janus({
	// …
	...postgres,
	invitations: { store: createDrizzleInvitations(db, { tables }), create, onAccepted },
});
```

`createDrizzleInvitations(db, { tables })` is the `InvitationStore` of the
opt-in invitations port of `@softistx/janus` (the flows that use it are in the
[invitations guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/invitations.md)).
It connects to nothing and creates nothing: **your migration creates the
`invitations` table**, and an application without invitations exports and
migrates none. One pending invitation per scope and address is a **partial
unique index** on `(scope, email) where status = 'pending'`, and a claim is one
conditional `update … where id = $1 and version = $2`, so of concurrent claims
exactly one wins. `deleteExpiredInvitations` is implemented (PostgreSQL has no
TTL): schedule it if you want lapsed rows gone, as the core already refuses a
lapsed code on every read. **It deletes every status**, accepted and revoked included: do not schedule
it on a table that holds history imported with `auth.invitations.importHistory`
(its records are long past `expiresAt`), or pass a `before` earlier than the
oldest of them. See [Migrating invitations](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/migrating-invitations.md#what-keeps-the-history). A failure is a `StoreFailure` with
`slot: 'invitations'`. The store honours the `lapsed` filter of `list` and
`count` (`status = 'pending' and expires_at <= now`, negated for `'exclude'`);
no schema change.

## API keys

```ts
// src/janus/schema.ts: destructure `apiKeys` too, and drizzle-kit migrates the table
export const { users, logins, sessions, tokens, socialLinks, passkeys, relations, apiKeys } = defineJanusTables();
```

```ts
import { createDrizzleAdapter, createDrizzleApiKeys } from '@softistx/janus-drizzle';
import * as tables from './janus/schema';

const postgres = createDrizzleAdapter(db, { tables });
const auth = janus({
	// …
	...postgres,
	apiKeys: {
		store: createDrizzleApiKeys(db, { tables }),
		prefix: 'sl_',
		lifetimes: ['30d'],
	},
});
```

`createDrizzleApiKeys(db, { tables })` is the `ApiKeyStore` of the opt-in API
key port of `@softistx/janus` (the flows are in the
[API keys guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/api-keys.md)).
**Your migration creates the `api_keys` table**; an application without API keys
exports and migrates none. Every conditional write is one statement:
`touchApiKey` carries its staleness test in the `where`, so of concurrent calls
on a stale key exactly one writes; `revokeApiKey` keeps the first `revoked_at`
(`coalesce`); `markApiKeyExpiryNotified` writes only `where expiry_notified_at
is null`. `updateApiKey` is one `update … where` holding the standing test (and
`replaced_by is null` when it replaces a key), so of concurrent rotations one
writes ([migration](docs/guide/migrations.md#to-030-replacing-a-service-key)).
Every optional capability, `bound`, `userBound`, `expiryNotice` and `update`, is
implemented: `scopes` and the bound object are stored as given (null columns
read back as absent fields), and the partial index `api_keys_bound` serves an
object's keys. `deleteExpiredApiKeys` is implemented (PostgreSQL has no TTL):
schedule it through `auth.collectExpired()` if you want lapsed rows gone, as
the core already refuses a lapsed key on every read; it deletes revoked keys
too. A failure is a `StoreFailure` with `slot: 'apiKeys'`.

**Service keys** (an object's keys, with no user and no expiry) are stored as
rows with a null `user_id` and a null `expires_at`, plus a `details` `jsonb`
column. A table created before this release needs one migration, **applied
before the code that uses it is deployed**:

```sql
alter table api_keys alter column user_id drop not null;
alter table api_keys alter column expires_at drop not null;
alter table api_keys add column details jsonb;
```

Rows already there are untouched. The store's `service` conformance cases
cover the null columns, and no user listing, revoke or delete reaches such a row.

## What the database holds

The port's records, one column per field. Nothing is encoded, so a row read in
`psql` looks like the record in the code. No name carries a prefix: the
database, or the PostgreSQL schema, is what keeps them apart from your own
tables.

| Table | Keys and indexes |
| --- | --- |
| `users` | `id` · `(id, type)` unique, for the logins' foreign key · `(type, id)` for listing · nullable `name_key` with `(type, name_key)` for `namePrefix` · a check that a password has both its hash and its date, or neither · a check that a second factor (`second_factor_method`, `_secret`, `_confirmed_at`, `_last_step`, `_recovery_codes`) has its method and its secret, or none of the five · a check that the method is `totp` and the last step not negative |
| `logins` | primary key `(type, login)`: **a login is unique per user type**, and the index an e-mail prefix (`list({ emailPrefix })`, `count`) is a `collate "C"` range scan of · `(user_id, type)` references the user, `on delete cascade` |
| `sessions` | `id` · `token_hash` unique · `user_id` · `expires_at`, for `collectExpired()` · nullable `amr text[]`, the methods the session proved ([migration](docs/guide/migrations.md#to-025-the-methods-a-session-proved)) |
| `tokens` | `token_hash` · `user_id` · `expires_at`, for `collectExpired()` · a check on `kind` · `code_hash`, and `attempts`, `not null default 0`, checked `>= 0` |
| `passkeys` | primary key `credential_id`, `collate "C"`: **a credential is registered once, and case counts** · `counter` is a `bigint` (an unsigned 32-bit counter) · `public_key` is stored verbatim · `rp_id` and `user_handle` are nullable, set only on a passkey imported from another instance ([migration to 0.31](docs/guide/migrations.md#to-031-the-relying-party-of-a-passkey)) · `user_id`, for listing and deleting a user's passkeys · no foreign key: the core deletes the passkeys after the user |
| `social_links` | primary key `(provider, account_id)`, both `collate "C"`: **an external account is linked once, and case counts** · `user_id`, for listing and deleting a user's links · no foreign key: the core deletes the links after the user |
| `relations` | one row per tuple, unique `nulls not distinct` over all six columns, subject first: the index `findObjects` pages · `(object_type, object_id, relation)` for one hop forwards |
| `invitations` (opt-in) | primary key `id` · `code_hash` unique: an invitation is found by the `sha256` of its code · `(scope, email)` unique where `status = 'pending'`: one pending invitation per scope and address · `(scope, id)` for listing · `expires_at`, for `deleteExpiredInvitations` · checks on `status` and `version` · identifiers `collate "C"`, so `Acme` and `acme` are two scopes |
| `api_keys` (opt-in) | primary key `id` · `secret_hash`: `sha256` of the secret, never the secret · `(user_id, id)` for listing and the per-user revoke and delete · a partial `(bound_type, bound_id, id)` index where `bound_type is not null`, for `listBoundApiKeys` · `expires_at`, for `deleteExpiredApiKeys` and `listExpiringApiKeys` · `scopes` is a `text[]`, null for a key without · no foreign key: the core deletes the keys after the user |

`logins` is also a `text[]` on `users`, which the store reads back in order.
PostgreSQL has no unique index over the elements of an array, so the `logins`
table plays that role, written in the same transaction as the user.

Every key column is `text collate "C"`, compared byte for byte as the port
requires. No secret is stored: sessions and tokens hold `sha256` of the secret,
passwords a self-describing hash, and `second_factor_secret` a TOTP secret
`@softistx/janus` has already sealed with your application's key —
`v1.<key id>.…` — which the store keeps byte for byte.
`second_factor_recovery_codes` holds keyed hashes of the recovery codes, never
a code, in the order written; no codes are `null`, read as `[]`.

## Traps

- **A user type with a `phone` needs `defineJanusTables({ phone: true })`,
  passed to the stores, and its migration.** The default tables have no
  `phone_verified_at`, so their stores say they cannot keep the proof of a
  phone and `janus()` refuses the type at wiring. Defining the tables with
  `{ phone: true }` in the schema file but not passing them to
  `createDrizzleStores` keeps that refusal; passing them before the
  migration ran fails every `users` query with `STORE_FAILED`
  ([To 0.29](docs/guide/migrations.md#to-029-the-proof-of-a-phone-opt-in)).
- **Hand the adapter the primary, never a read replica.** `@softistx/janus`
  counts on a read seeing every write that completed before it: a sign-in
  re-reads the user to catch a password written while it ran. A replica
  that lags misses that write, and the sign-in goes through. Pass the
  `db` that writes, not one routed to replicas.
- **Upgrading to 0.2 needs a migration.** The tables gained columns for the
  second factor and for attempts at a code. Deployed without them, every
  query on `users` and `tokens` fails with `STORE_FAILED`, caused by
  `column "second_factor_method" does not exist` (or `"code_hash"`).
  Run `bunx drizzle-kit generate`, then `bunx drizzle-kit migrate`, before
  deploying — with `--config` naming Janus's config if it has its own.
  [Upgrading](docs/guide/migrations.md#upgrading) shows what it writes.
- **Upgrading to 0.4 needs a migration too.** `users` gained
  `second_factor_recovery_codes`, and its whole-factor check now covers it.
  Deployed without it, every query on `users` fails with `STORE_FAILED`,
  caused by `column "second_factor_recovery_codes" does not exist`.
  [To 0.4](docs/guide/migrations.md#to-04-recovery-codes) shows the two
  statements drizzle-kit writes.
- **Upgrading to 0.5 needs a migration as well.** The check on
  `tokens.kind` admits the new kind `stepUp`. Deployed without it, every
  step-up request fails with `STORE_FAILED`, caused by `new row for relation
  "tokens" violates check constraint "tokens_kind"`.
  [To 0.5](docs/guide/migrations.md#to-05-the-step-up-kind) shows the one
  statement drizzle-kit writes.
- **Upgrading to 0.6 needs the same kind of migration.** The check admits
  `magicLink`, `@softistx/janus` 0.15's sign-in link. Deployed without it,
  every `magicLink.request` fails with `STORE_FAILED`, caused by the same
  `violates check constraint "tokens_kind"`.
  [To 0.6](docs/guide/migrations.md#to-06-the-sign-in-link-kind) shows the
  statement.
- **Upgrading to 0.8 needs the same kind of migration.** The check admits
  `changeEmail`, `@softistx/janus` 0.23's token for a change of e-mail. Deployed
  without it, the first write of such a token fails with `STORE_FAILED`,
  caused by the same `violates check constraint "tokens_kind"`.
  [To 0.8](docs/guide/migrations.md#to-08-the-e-mail-change-kind) shows the
  statement.
- **Social sign-in needs a migration, and only then (0.14).** A sixth table,
  `social_links`, and `socialFlow` in the check on `tokens.kind`. The stores
  wire the `socialLinks` slot only when the `{ tables }` you pass include
  `socialLinks`: an application that does not use social sign-in changes
  nothing and applies nothing. Wired before the migration, deleting a user
  fails with `STORE_FAILED`, caused by `relation "social_links" does not
  exist`. [To 0.14](docs/guide/migrations.md#to-014-social-links-and-the-socialflow-kind)
  shows the statements.
- **Passkeys need a migration, and only then (0.16).** A `passkeys` table, and
  `passkeyRegistration` in the check on `tokens.kind`. The stores wire the
  `passkeys` slot only when the `{ tables }` you pass include `passkeys`: an
  application without passkeys changes nothing and applies nothing. Wired
  before the migration, the slot fails with `STORE_FAILED`, caused by
  `relation "passkeys" does not exist`.
  [To 0.16](docs/guide/migrations.md#to-016-passkeys-and-the-passkeyregistration-kind)
  shows the statements.
- **Your migrations create the tables, not this package.** The core never
  manages a schema, and the stores create nothing per request. Without the
  exports in your schema file, the first sign-up fails with `STORE_FAILED`,
  caused by `relation "users" does not exist`.
- **Upgrading to 0.27 (service keys) needs a migration, applied before
  deploying.** `api_keys.user_id` and `expires_at` become nullable and a
  `details jsonb` column is added. The adapter now selects and inserts
  `details`, so until the migration runs **every API-key read and insert
  fails** with `STORE_FAILED`, caused by `column "details" does not exist`,
  user keys included. [To 0.27](docs/guide/migrations.md#to-027-service-keys)
  shows the SQL.
- **Keep every export in the schema file.** drizzle-kit writes a
  `DROP TABLE` for a table the schema no longer names.
- **With a PostgreSQL schema, export it, and pass the adapter its tables.**
  drizzle-kit writes `CREATE SCHEMA` only for an exported `pgSchema`. A
  factory not given `{ tables }` queries `public`: if your application has a
  `users` table there, deleting a user through the store deletes from yours.
  `createDrizzleAdapter(db, { tables: janusTables })`, with the object your
  schema file exports.
- **Call `auth.collectExpired()` on a schedule.** PostgreSQL has no TTL, so
  lapsed sessions stay in `sessions` and lapsed tokens in `tokens` until
  something deletes them. The core still refuses them on every read.
  `collectExpired()` deletes both and answers how many in all. The tokens
  matter: `@softistx/janus`'s sign-in throttle adds a row per login tried and per
  15-minute window — a login nobody holds included — and its mail throttle
  one per flow, address or user and window. The first run after an upgrade
  deletes the whole backlog in one statement, so run it off-peak.
- **Upgrading to 0.9 recommends a migration.** `tokens` gains an index on
  `expires_at`, one `CREATE INDEX`. Without it the delete scans the table.
  Drop a hand-made `tokens (expires_at)` index first, or the column keeps two.
  [To 0.9](docs/guide/migrations.md#to-09-an-index-on-tokensexpires_at) shows
  the statement.
- **Upgrading to 0.10 needs a migration.** `users` gains the nullable columns
  `avatar_id` and `avatar_updated_at` and the check `users_avatar_whole`. Until
  they exist, every query on `users` fails with `STORE_FAILED`, not only an
  avatar write. [To 0.10](docs/guide/migrations.md#to-010-the-avatar) shows the
  SQL.
- **Upgrading to 0.24 needs a migration.** `users` gains the nullable
  `name_key` column and the index `users_type_name_key`, which
  `list({ namePrefix })` and `count` read. Until they exist, every query on
  `users` fails with `STORE_FAILED`. [To 0.24](docs/guide/migrations.md#to-024-a-name-key-on-users)
  shows the SQL and a backfill for the users written before.
- **A unique violation on anything but a login is a `StoreFailure`, not
  `LOGIN_TAKEN`.** Such a violation is an adapter bug. Reporting it as a taken
  login would tell somebody their e-mail is in use when it is not.
- **A user's write and a relation write of more than one tuple are
  transactions**, through `@softistx/drizzle`'s `withTransaction`. They are not
  retried for you. A sign-up and a relation write are idempotent, so retry
  them; an update after a timeout answers `VERSION_CONFLICT` if the first
  attempt landed, so read the user again.
- **PostgreSQL stores no NUL character, and a user's fields never hold one.**
  `@softistx/janus` refuses `\u0000` and a lone surrogate in fields with
  `USER_INVALID`, and answers a login holding one as nobody's, before any
  store is asked.
- **Columns are `snake_case`.** This follows PostgreSQL's own convention and
  `@softistx/drizzle`'s columns, so hand-written SQL needs no quotes. The records
  the stores return are camelCase, as everywhere in Janus.

## Documentation

- [Guides](docs/README.md): wiring the stores, where the tables live and how to back them up, and the tables in your migrations
- [Troubleshooting](docs/troubleshooting.md): look up the error message you see
- [Roadmap](docs/roadmap.md): what is next, and what is not planned

## Type safety, counted

Ten plausible mistakes are refused by the compiler, each with a
`@ts-expect-error` case in `test/types/adapter.ts`:
- a connection string instead of a Drizzle instance;
- the driver's client instead of the Drizzle instance over it;
- a Drizzle instance over SQLite;
- a schema's name, `'janus'`, instead of the `pgSchema` the schema file
  exports;
- `{ schema }` given to a factory, instead of the tables built in it;
- the tables given bare, instead of as `{ tables }`;
- a `tables` missing a required table (only `socialLinks`, `passkeys`, `invitations` and `apiKeys` may be left out);
- `createDrizzleInvitations` given `tables` without `invitations`, since the store requires its table;
- `createDrizzleApiKeys` given `tables` without `apiKeys`, for the same reason;
- the `phone_verified_at` column read off tables defined without `{ phone: true }`.

## Licence

MIT
