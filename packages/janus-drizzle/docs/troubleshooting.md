# Troubleshooting `@softistx/janus-drizzle`

Installing `@softistx/janus*` fails with a 401 or 404? See
[the install entry](https://github.com/softistx/janus/blob/develop/packages/janus/docs/troubleshooting.md#installing-softistx-packages).

Each entry is headed by the text you see: a compiler error, a message, or an
error `code`. Search this page for the words of your message.

This adapter **defines no error class**. Every error it throws is one of
`@softistx/janus`'s: `StoreFailure`, `StoreConflict` or `NotFoundError`. So the
codes, and the response each one deserves, are those of the core. The errors
the core raises itself (`CREDENTIALS_INVALID`, `TOKEN_EXPIRED`,
`PERMISSION_DEPTH`, …) are in
[`@softistx/janus`'s troubleshooting](https://github.com/softistx/janus/blob/develop/packages/janus/docs/troubleshooting.md).

How PostgreSQL's errors become the port's:

| What PostgreSQL reports | What you get |
| --- | --- |
| A login another user of the type holds | `LOGIN_TAKEN`, carrying `login` and `userType` |
| A row with this id already there | Nothing: the insert was a retry, and returns what is stored — or `NOT_FOUND` if the user was deleted between the two |
| A unique violation on any other constraint | `STORE_FAILED` |
| A check or foreign key refusing a row | `STORE_FAILED` |
| Anything else | `STORE_FAILED`, with the driver's error as `cause` (see below) |

## Index

**Install and types**
- [`TS2834: Relative import paths need explicit file extensions …`](#ts2834-relative-import-paths-need-explicit-file-extensions-in-ecmascript-imports-when---moduleresolution-is-node16-or-nodenext)
- [`TS2345: Argument of type '…' is not assignable to parameter of type 'PgDatabase'.`](#ts2345-argument-of-type--is-not-assignable-to-parameter-of-type-pgdatabase)
- [`TS2322: Type 'string' is not assignable to type 'PgSchema<string>'.`](#ts2322-type-string-is-not-assignable-to-type-pgschemastring)
- [`TS2353: Object literal may only specify known properties, and 'schema' does not exist in type 'DrizzleAdapterOptions<…>'.`](#ts2353-object-literal-may-only-specify-known-properties-and-schema-does-not-exist-in-type-drizzleadapteroptions)
- [`Property 'invitations' is missing in type …`](#property-invitations-is-missing-in-type-)
- [`TS2353: Object literal may only specify known properties, and 'users' does not exist in type 'Pick<…, "invitations">'.`](#ts2353-object-literal-may-only-specify-known-properties-and-users-does-not-exist-in-type-pick-invitations)
- [`TS2559: Type '{ users: …; … }' has no properties in common with type 'DrizzleAdapterOptions<…>'.`](#ts2559-type--users----has-no-properties-in-common-with-type-drizzleadapteroptions)
- [`error instanceof StoreFailure` is `false` for an outage](#error-instanceof-storefailure-is-false-for-an-outage)

**Setup**
- [`STORE_FAILED` caused by `relation "users" does not exist`](#store_failed-caused-by-relation-users-does-not-exist)
- [`STORE_FAILED` caused by `column "second_factor_method" does not exist`](#store_failed-caused-by-column-second_factor_method-does-not-exist)
- [`STORE_FAILED` caused by `column "second_factor_recovery_codes" does not exist`](#store_failed-caused-by-column-second_factor_recovery_codes-does-not-exist)
- [`STORE_FAILED` caused by `column "avatar_id" does not exist`](#store_failed-caused-by-column-avatar_id-does-not-exist)
- [`STORE_FAILED` caused by `column "name_key" does not exist`](#store_failed-caused-by-column-name_key-does-not-exist)
- [`STORE_FAILED` caused by `column "phone_verified_at" does not exist`](#store_failed-caused-by-column-phone_verified_at-does-not-exist)
- [`janus: the user type "…" configures phone and store.users does not keep phoneVerifiedAt`](#janus-the-user-type--configures-phone-and-storeusers-does-not-keep-phoneverifiedat)
- [`STORE_FAILED` caused by `null value in column "invited_by"`](#store_failed-caused-by-null-value-in-column-invited_by--violates-not-null-constraint)
- [`STORE_FAILED` caused by `column "ref" does not exist`](#store_failed-caused-by-column-ref-does-not-exist)
- [`STORE_FAILED` caused by `column "revoked_by" does not exist`](#store_failed-caused-by-column-revoked_by-does-not-exist)
- [`STORE_FAILED` caused by `relation "social_links" does not exist`](#store_failed-caused-by-relation-social_links-does-not-exist)
- [`STORE_FAILED` caused by `relation "passkeys" does not exist`](#store_failed-caused-by-relation-passkeys-does-not-exist)
- [`STORE_FAILED` caused by `relation "invitations" does not exist`](#store_failed-caused-by-relation-invitations-does-not-exist)
- [`STORE_FAILED` caused by `relation "api_keys" does not exist`](#store_failed-caused-by-relation-api_keys-does-not-exist)
- [`STORE_FAILED` caused by `new row for relation "tokens" violates check constraint "tokens_kind"`](#store_failed-caused-by-new-row-for-relation-tokens-violates-check-constraint-tokens_kind)
- [`STORE_FAILED` caused by `column "type" does not exist`](#store_failed-caused-by-column-type-does-not-exist)
- [`schema "janus" does not exist` while migrating](#schema-janus-does-not-exist-while-migrating)
- [`syntax error at or near "NULLS"` while migrating](#syntax-error-at-or-near-nulls-while-migrating)
- [The migration drops Janus's tables](#the-migration-drops-januss-tables)

**Runtime**
- [`STORE_FAILED`: `<slot>.<operation>: the store could not answer`](#store_failed-slotoperation-the-store-could-not-answer)
- [`LOGIN_TAKEN`: `<operation>: the login is taken by another <type>`](#login_taken-operation-the-login-is-taken-by-another-type)
- [`NOT_FOUND` / `VERSION_CONFLICT`: `updateUser: …`](#not_found--version_conflict-updateuser-)
- [The `sessions` or `tokens` table keeps growing](#the-sessions-or-tokens-table-keeps-growing)
- [`NOT_FOUND`: `insertUser: the user was deleted meanwhile`](#not_found-insertuser-the-user-was-deleted-meanwhile)

---

## Install and types

### `TS2834: Relative import paths need explicit file extensions in ECMAScript imports when '--moduleResolution' is 'node16' or 'nodenext'.`

With `skipLibCheck: true`, the same cause shows up instead as
`TS2305: Module '"@softistx/janus-drizzle"' has no exported member '<name>'.`

**When:** you type-check with `"moduleResolution": "node16"` or `"nodenext"`.

**Why:** an older release of this package or of `@softistx/janus`, whose
declarations import without extensions. Current releases carry the `.js` those
resolutions need.

**Fix:** upgrade both. To stay on the older releases, use the bundler
resolution.

```json
{ "compilerOptions": { "module": "preserve", "moduleResolution": "bundler" } }
```

### `TS2345: Argument of type '…' is not assignable to parameter of type 'PgDatabase'.`

`'…'` is `'string'` for a connection string, or the client's type.

**When:** you pass `createDrizzleAdapter` a connection string, the driver's own
client (a `pg` `Pool`, a `postgres()` sql, a `PGlite`), or a Drizzle instance
over SQLite.

**Why:** the adapter takes a Drizzle PostgreSQL instance and connects to
nothing itself.

**Fix:** wrap the client with Drizzle's PostgreSQL `drizzle()` for its driver.

```ts
import { drizzle } from 'drizzle-orm/node-postgres';

const postgres = createDrizzleAdapter(
	drizzle(process.env.DATABASE_URL ?? 'postgres://localhost:5432/app'),
);
```

### `TS2322: Type 'string' is not assignable to type 'PgSchema<string>'.`

**When:** `defineJanusTables({ schema: 'janus' })`.

**Why:** `schema` is the `pgSchema(…)` itself, which your schema file must
export anyway: drizzle-kit writes `CREATE SCHEMA` only for an exported one.

**Fix:**

```ts
export const janus = pgSchema('janus');
export const janusTables = defineJanusTables({ schema: janus });
```

### `TS2353: Object literal may only specify known properties, and 'schema' does not exist in type 'DrizzleAdapterOptions<…>'.`

**When:** `createDrizzleAdapter(db, { schema: janus })`, or the same given to
`createDrizzleStores` or `createDrizzleRelations`.

**Why:** the factories take the tables themselves, not how to build them, so
the stores query exactly the tables your migration created.

**Fix:** pass the object your schema file exports.

```ts
createDrizzleAdapter(db, { tables: janusTables });
```

### `Property 'invitations' is missing in type …`

Reported on the `tables` argument as `TS2322: Type '{ … }' is not assignable to type 'DrizzleAdapterOptions<"invitations">'`, with this line beneath.

**When:** `createDrizzleInvitations(db, { tables })` where `tables` has no `invitations`.

**Why:** `invitations` is opt-in. The adapter and the stores take the tables with or without it, but `createDrizzleInvitations` is typed `DrizzleAdapterOptions<'invitations'>` and requires it.

**Fix:** export `invitations` from the schema file and pass the tables that include it; see [To 0.17](guide/migrations.md#to-017-invitations).

```ts
export const janusTables = defineJanusTables();
export const { users, logins, sessions, tokens, invitations, relations } = janusTables;
// …
createDrizzleInvitations(db, { tables: janusTables });
```

### `TS2353: Object literal may only specify known properties, and 'users' does not exist in type 'Pick<…, "invitations">'.`

**When:** `createDrizzleInvitations(db, { tables: { users, logins, sessions, tokens, invitations } })`: an object literal with other tables beside `invitations`.

**Why:** the store reads only `invitations`, so its `tables` option is typed with that one table, and a literal with more keys is an excess property.

**Fix:** pass the variable, or only `invitations`.

```ts
createDrizzleInvitations(db, { tables: janusTables });
createDrizzleInvitations(db, { tables: { invitations } });
```

### `TS2559: Type '{ users: …; … }' has no properties in common with type 'DrizzleAdapterOptions<…>'.`

**When:** `createDrizzleAdapter(db, janusTables)`: the tables given bare.

**Why:** the second argument is options; the tables are one of them.

**Fix:**

```ts
createDrizzleAdapter(db, { tables: janusTables });
```

### `error instanceof StoreFailure` is `false` for an outage

**When:** an outage rejects with an error whose `code` is `'STORE_FAILED'`,
yet `instanceof StoreFailure` is `false` in your code.

**Why:** two copies of `@softistx/janus` are installed: the one you import, and
another under this adapter. `@softistx/janus` is a peer so that there is one copy.

**Fix:** keep one copy. `bun pm ls | grep @softistx/janus` should print one
version. Align the version you depend on with the adapter's peer range.

---

## Setup

### `STORE_FAILED` caused by `relation "users" does not exist`

The code is `42P01`: `sqlState` on the `DataError` in `cause`, or `errno`
under it over Bun's `SQL`. It can name `logins`, `sessions`, `tokens` or
`relations` just as well, or `janus.users` and the like.

**When:** the first call that reaches the database: a sign-up, a sign-in, a
`can()`.

**Why:** one of two things.
- Your migrations never created the tables. The core never manages a schema,
  and neither do the stores.
- They did, in a PostgreSQL schema, and the factory was not given
  `{ tables }`: it queries `users` in the connection's `search_path`, not
  `janus.users`.
  Or the Drizzle instance is connected to your application's database while
  the tables are in Janus's own.

**Fix:** export the six tables from a drizzle-kit schema file, then generate
and apply a migration.

```ts
// src/janus/schema.ts
import { defineJanusTables } from '@softistx/janus-drizzle';

export const { users, logins, sessions, tokens, socialLinks, relations } = defineJanusTables();
```

```sh
# With a database of its own, name its config; with a schema of its own, it is your application's.
bunx drizzle-kit generate --config drizzle.janus.config.ts
bunx drizzle-kit migrate --config drizzle.janus.config.ts
```

drizzle-kit reads top-level table exports only: exporting the object
`defineJanusTables()` returns, whole, creates nothing.

With a PostgreSQL schema, pass the adapter the tables built in it:

```ts
createDrizzleAdapter(db, { tables: janusTables }); // from the schema file
```

### `STORE_FAILED` caused by `column "second_factor_method" does not exist`

Also `column "code_hash" does not exist`, or `column "attempts" does not
exist`. The code is `42703`.

**When:** after upgrading to 0.2, on the first sign-up, sign-in or one-time
token.

**Why:** the tables gained six columns — four `second_factor_*` on `users`,
`code_hash` and `attempts` on `tokens` — and the migration that adds them was
not generated, or not applied.

**Fix:** generate and apply it with Janus's own drizzle-kit config, before the
new version serves requests. See [upgrading](guide/migrations.md#upgrading).

```sh
bunx drizzle-kit generate --config drizzle.janus.config.ts
bunx drizzle-kit migrate --config drizzle.janus.config.ts
```

### `STORE_FAILED` caused by `column "second_factor_recovery_codes" does not exist`

The code is `42703`.

**When:** after upgrading to 0.4, on the first query that reads or writes a
user — a sign-up, a sign-in, `authenticate`.

**Why:** `users` gained the `second_factor_recovery_codes` column, which holds
the recovery codes' hashes, and the migration that adds it was not generated,
or not applied.

**Fix:** generate and apply it before the new version serves requests. It adds
one nullable column and re-creates the `users_second_factor_whole` check; see
[To 0.4](guide/migrations.md#to-04-recovery-codes).

```sh
bunx drizzle-kit generate --config drizzle.janus.config.ts
bunx drizzle-kit migrate --config drizzle.janus.config.ts
```

### `STORE_FAILED` caused by `column "avatar_id" does not exist`

The code is `42703`.

**When:** after upgrading to 0.10, on the first query that reads or writes a
user — a sign-up, a sign-in, `authenticate`.

**Why:** `users` gained the `avatar_id` and `avatar_updated_at` columns, which
hold the avatar's opaque id and when it was set, and the migration that adds
them was not generated, or not applied.

**Fix:** generate and apply it before the new version serves requests. It adds
two nullable columns and the `users_avatar_whole` check; see
[To 0.10](guide/migrations.md#to-010-the-avatar).

```sh
bunx drizzle-kit generate --config drizzle.janus.config.ts
bunx drizzle-kit migrate --config drizzle.janus.config.ts
```

### `STORE_FAILED` caused by `column "name_key" does not exist`

The code is `42703`.

**When:** after upgrading to 0.24, on the first query that reads or writes a
user.

**Why:** `users` gained the `name_key` column and the `users_type_name_key`
index, which `namePrefix` searches, and the migration that adds them was not
generated, or not applied.

**Fix:** generate and apply it before the new version serves requests; see
[To 0.24](guide/migrations.md#to-024-a-name-key-on-users), which also backfills
the users written before.

```sh
bunx drizzle-kit generate --config drizzle.janus.config.ts
bunx drizzle-kit migrate --config drizzle.janus.config.ts
```

### `STORE_FAILED` caused by `column "phone_verified_at" does not exist`

The code is `42703`.

**When:** after passing tables defined with `defineJanusTables({ phone: true })`
to the stores (0.29), on the first query that reads or writes a user.

**Why:** those tables' `users` has the `phone_verified_at` column, and the
migration that adds it was not generated, or not applied.

**Fix:** generate and apply it before the new code serves requests; see
[To 0.29](guide/migrations.md#to-029-the-proof-of-a-phone-opt-in).

```sql
ALTER TABLE "users" ADD COLUMN "phone_verified_at" timestamp(3) with time zone;
```

### `janus: the user type "…" configures phone and store.users does not keep phoneVerifiedAt`

The full message ends `(store.users.phoneProof is not true) — …`. A
`TypeError` from `janus()`, at wiring.

**When:** a user type has a `phone` and the stores were made over tables
defined without `{ phone: true }` — `createDrizzleStores(db)` with no
`tables`, or with the default `defineJanusTables()`.

**Why:** only the `users` of `defineJanusTables({ phone: true })` has the
column that keeps the proof of a phone, so only its stores say
`users.phoneProof: true`.

**Fix:** define the tables with `{ phone: true }` in the schema file, migrate,
and pass the same tables to the stores:

```ts
export const tables = defineJanusTables({ phone: true });
const store = createDrizzleStores(db, { tables });
```

### `STORE_FAILED` caused by `relation "social_links" does not exist`

The code is `42P01`.

**When:** after passing `socialLinks` in `{ tables }` (0.14), on `auth.delete`
— deleting a user is the first call that reaches the `socialLinks` slot — and
on every social link call.

**Why:** the slot is wired because the tables you passed include `socialLinks`,
and the migration that creates `social_links` was not generated, or not
applied. Most often the schema file does not export `socialLinks` yet, so
drizzle-kit has nothing to generate.

**Fix:** export `socialLinks` from the schema file, then generate and apply
the migration (or stop passing it, if you do not use social sign-in); see
[To 0.14](guide/migrations.md#to-014-social-links-and-the-socialflow-kind).

```sh
bunx drizzle-kit generate --config drizzle.janus.config.ts
bunx drizzle-kit migrate --config drizzle.janus.config.ts
```

### `STORE_FAILED` caused by `relation "passkeys" does not exist`

The code is `42P01`.

**When:** after passing `passkeys` in `{ tables }` (0.16), on `auth.delete` and on every passkey call.

**Why:** the slot is wired because the tables you passed include `passkeys`, and the migration that creates `passkeys` was not generated, or not applied. Most often the schema file does not export `passkeys` yet.

**Fix:** export `passkeys` from the schema file, then generate and apply the migration (or stop passing it, if you do not use passkeys); see [To 0.16](guide/migrations.md#to-016-passkeys-and-the-passkeyregistration-kind).

```sh
bunx drizzle-kit generate --config drizzle.janus.config.ts
bunx drizzle-kit migrate --config drizzle.janus.config.ts
```

### `STORE_FAILED` caused by `relation "api_keys" does not exist`

The code is `42P01`.

**When:** after wiring `createDrizzleApiKeys` (0.22), on every API key call.

**Why:** the migration that creates `api_keys` was not generated, or not applied. Most often the schema file does not export `apiKeys` yet.

**Fix:** export `apiKeys` from the schema file, then generate and apply the migration; see [To 0.22](guide/migrations.md#to-022-api-keys).

```sh
bunx drizzle-kit generate --config drizzle.janus.config.ts
bunx drizzle-kit migrate --config drizzle.janus.config.ts
```

### `STORE_FAILED` caused by `relation "invitations" does not exist`

The code is `42P01`.

**When:** after wiring `createDrizzleInvitations` (0.17), on every invitation call.

**Why:** the migration that creates `invitations` was not generated, or not applied. Most often the schema file does not export `invitations` yet.

**Fix:** export `invitations` from the schema file, then generate and apply the migration; see [To 0.17](guide/migrations.md#to-017-invitations).

```sh
bunx drizzle-kit generate --config drizzle.janus.config.ts
bunx drizzle-kit migrate --config drizzle.janus.config.ts
```

### `STORE_FAILED` caused by `null value in column "invited_by" … violates not-null constraint`

The code is `23502`.

**When:** after upgrading to 0.19, on `invitations.issue({ …, invitedBy: null })` (an invitation the system issued). Invitations with an inviter work.

**Why:** `invitations.invited_by` is nullable since 0.19, and the migration that drops its `NOT NULL` was not generated, or not applied.

**Fix:** generate and apply it before issuing system invitations; see
[To 0.19](guide/migrations.md#to-019-who-acted-on-an-invitation-and-its-user-type).

```sql
ALTER TABLE "invitations" ALTER COLUMN "invited_by" DROP NOT NULL;
```

### `STORE_FAILED` caused by `column "ref" does not exist`

The code is `42703`.

**When:** after upgrading to 0.18, on the first invitation call — `issue`, `list`, `count`, `preview`, `accept`.

**Why:** `invitations` gained the nullable `ref` column and the `invitations_scope_ref_id` index, and the migration that adds them was not generated, or not applied.

**Fix:** generate and apply it before the new version serves requests. It adds one nullable column and one index; see
[To 0.18](guide/migrations.md#to-018-a-ref-on-invitations).

```sh
bunx drizzle-kit generate --config drizzle.janus.config.ts
bunx drizzle-kit migrate --config drizzle.janus.config.ts
```

### `STORE_FAILED` caused by `column "revoked_by" does not exist`

The code is `42703`.

**When:** after upgrading to 0.19, on the first invitation call — `issue`, `list`, `count`, `get`, `preview`, `accept`, `revoke`, `resend`.

**Why:** `invitations` gained the nullable `revoked_by`, `resent_by` and `type` columns, and the migration that adds them was not generated, or not applied.

**Fix:** generate and apply it before the new version serves requests. It adds three nullable columns (`revoked_by`, `resent_by`, `type`); see
[To 0.19](guide/migrations.md#to-019-who-acted-on-an-invitation-and-its-user-type).

### `STORE_FAILED` caused by `new row for relation "tokens" violates check constraint "tokens_kind"`

The code is `23514`.

**When:** after upgrading to 0.5, on a step-up request — the first write of
a token of kind `stepUp`; after upgrading to 0.6, on `magicLink.request` —
the first write of a token of kind `magicLink`; after upgrading to 0.8, on
the first write of a token of kind `changeEmail`; after upgrading to 0.14,
the first write of a token of kind `socialFlow`; after upgrading to 0.16, the
first write of a token of kind `passkeyRegistration` (a passkey registration
starting). Every other flow still works.

**Why:** the `tokens_kind` check lists the kinds a token may have, and the
migration that adds the new kind to it was not generated, or not applied.

**Fix:** generate and apply it. It re-creates the one check, and rewrites no
row; see [To 0.5](guide/migrations.md#to-05-the-step-up-kind) and
[To 0.6](guide/migrations.md#to-06-the-sign-in-link-kind), [To 0.14](guide/migrations.md#to-014-social-links-and-the-socialflow-kind) and
[To 0.16](guide/migrations.md#to-016-passkeys-and-the-passkeyregistration-kind).

```sh
bunx drizzle-kit generate --config drizzle.janus.config.ts
bunx drizzle-kit migrate --config drizzle.janus.config.ts
```

### `STORE_FAILED` caused by `column "type" does not exist`

Also `column "type" of relation "users" does not exist`, or another column of
Janus's tables. The code is `42703`.

**When:** the tables are in a PostgreSQL schema of their own, and your
application has a `users` (or `sessions`, …) table of its own in `public`.

**Why:** the factory was not given `{ tables }`, so it queries `public.users`:
your table, not Janus's. Reads fail on its columns. **A delete can succeed**,
and delete from your table.

**Fix:** pass the tables your schema file exports, and check your own tables
for rows deleted meanwhile.

```ts
createDrizzleAdapter(db, { tables: janusTables });
```

### `schema "janus" does not exist` while migrating

The code is `3F000`. `janus` is the name your `pgSchema(…)` gives.

**When:** applying the migration that creates `"janus"."users"`.

**Why:** the schema file passes `pgSchema('janus')` to `defineJanusTables`
without exporting it. drizzle-kit writes `CREATE SCHEMA` only for a schema it
finds exported, so the migration creates tables in a schema that does not
exist.

**Fix:** export it, and generate the migration again.

```ts
export const janus = pgSchema('janus');
export const janusTables = defineJanusTables({ schema: janus });
export const { users, logins, sessions, tokens, socialLinks, relations } = janusTables;
```

### `syntax error at or near "NULLS"` while migrating

**When:** applying the migration that creates `relations`.

**Why:** the tuple constraint is `UNIQUE NULLS NOT DISTINCT`, which PostgreSQL
accepts from version 15. Before that, two rows for one entity (whose
`subject_relation` is `null`) would not collide, and a tuple could be stored
twice.

**Fix:** run PostgreSQL 15 or later. An application that only authenticates
can leave `relations` out of its schema file, and then never passes
`createDrizzleRelations`.

### The migration drops Janus's tables

**When:** `drizzle-kit generate` writes `DROP TABLE "users"` (or another of
the six) into a migration.

**Why:** the schema no longer exports that table: an export was removed, or
the schema file moved out of the drizzle-kit config's `schema`. drizzle-kit
drops what the schema no longer names.

**Fix:** delete that migration before applying it, and export all six tables
again. Applied, it deletes every user.

---

## Runtime

### `STORE_FAILED`: `<slot>.<operation>: the store could not answer`

**When:** any call, for as long as the database cannot answer: a refused
connection, a timeout, a failover, a missing table, a permission denied.

**Why:** the adapter never turns a failure into an absence. An outage is not
"no such user".

**Fix:** answer 503 and let the client retry; log `cause` for the details.

```ts
import { StoreFailure } from '@softistx/janus';

if (error instanceof StoreFailure) {
	console.error(error.slot, error.operation, error.cause);
}
```

What `cause` is depends on the driver. Over `node-postgres`, postgres.js and
PGlite it is `@softistx/drizzle`'s `DataError`, whose `sqlState` is PostgreSQL's
code — `42P01`, `57P01`. Over Bun's `SQL` it is Drizzle's `DrizzleQueryError`:
Bun reports the code as `errno`, which `@softistx/drizzle` does not read yet, so
the code is `error.cause.cause.errno`.

`slot` is `users`, `sessions`, `tokens` or `relations`; `operation` is the port
method.

### `LOGIN_TAKEN`: `<operation>: the login is taken by another <type>`

**When:** a sign-up, or an update that changes a login, with a login another
user of the same type holds.

**Why:** a login is unique per user type, by the `logins` table's primary key. The
same e-mail may hold a patient and a staff user.

**Fix:** tell the user the login is taken. `error.login` and `error.userType`
name it; the message does not, since it never carries a value.
`@softistx/janus-hono` answers it 409.

### `NOT_FOUND` / `VERSION_CONFLICT`: `updateUser: …`

**When:** `update`, `setActive`, `setPassword` or `changePassword` races another
write or a deletion.

**Why:** every user write is conditional on the version just read. Nothing was
written.

**Fix:** read the user again and retry, or tell the user it changed meanwhile.

### The `sessions` or `tokens` table keeps growing

**When:** rows whose `expires_at` has passed are never deleted. In `tokens`
they are mostly the throttles' counts: a row per login tried and per window.

**Why:** PostgreSQL has no TTL. The core refuses a lapsed session on every
read, but deleting it, and deleting a lapsed token, is
`auth.collectExpired()`'s job.

**Fix:** schedule it. If the delete is slow, `tokens` lacks its
`tokens_expires_at` index: [To 0.9](guide/migrations.md#to-09-an-index-on-tokensexpires_at).

```ts
const collected = await auth.collectExpired(); // hourly
```

### `NOT_FOUND`: `insertUser: the user was deleted meanwhile`

**When:** a sign-up or `create` is retried after a timeout, and the user its
first attempt stored was deleted before the retry read it back.

**Why:** the retry found a row with its id already there, which makes it a
retry, and then found no user to return. Nothing was written by the retry.

**Fix:** treat it as the deletion it raced: the user is gone. Sign up again
if that is what the caller wants.
