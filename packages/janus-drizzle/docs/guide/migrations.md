# The tables in your migrations

This page covers:
- adding the tables to the schema drizzle-kit reads;
- what the migration creates;
- upgrading: the migration a new version of the tables needs;
- collecting lapsed sessions and tokens;
- what the database holds.

The core never manages a schema, and the stores create nothing per request.
**Your migrations create the tables**, as they create your own.

## In your schema

`defineJanusTables()` returns the tables. Export them from the file, or
one of the files, that a drizzle-kit config names as `schema`:

```ts
// src/janus/schema.ts
import { defineJanusTables } from '@softistx/janus-drizzle';

export const { users, logins, sessions, tokens, socialLinks, passkeys, invitations, relations } = defineJanusTables();
```

Which config, and which database, is the choice
[Where the tables live](database.md) walks through: a database of its own,
with a drizzle-kit config of its own (recommended), or a PostgreSQL schema of
its own, `defineJanusTables({ schema: janus })`, in your application's
schema file.

Then generate and apply the migration with that config:

```sh
bunx drizzle-kit generate --config drizzle.janus.config.ts
bunx drizzle-kit migrate --config drizzle.janus.config.ts
```

With a schema of its own in your application's database, it is your
application's config, so the plain `bunx drizzle-kit generate` and `migrate`.

drizzle-kit only picks up top-level table exports, so export each table: the
object `defineJanusTables()` returns is not itself a table, and drizzle-kit
finds nothing in it. Measured on drizzle-kit 1.0.0-rc.4.

**Keep every table you export.** `socialLinks`, `passkeys` and `invitations` are the ones you may leave out
until you turn social sign-in, passkeys or invitations on. drizzle-kit writes a `DROP TABLE` for a table the schema no
longer names, and that drops every user. Read the migration before you apply
it, as with any other.

An application that only authenticates can leave out `relations`, as long as
it never passes `createDrizzleRelations`. `createDrizzleAdapter` needs the
five others.

## What the migration creates

It needs **PostgreSQL 15 or later**: the tuple constraint is `unique nulls not
distinct`.

```sql
CREATE TABLE "users" (
	"id" text collate "C" PRIMARY KEY,
	"type" text collate "C" NOT NULL,
	"schema_version" text NOT NULL,
	"active" boolean NOT NULL,
	"fields" jsonb NOT NULL,
	"logins" text[] NOT NULL,
	"password_hash" text,
	"password_updated_at" timestamp(3) with time zone,
	"second_factor_method" text,
	"second_factor_secret" text,
	"second_factor_confirmed_at" timestamp(3) with time zone,
	"second_factor_last_step" integer,
	"second_factor_recovery_codes" text[],
	"avatar_id" text,
	"avatar_updated_at" timestamp(3) with time zone,
	"email_verified_at" timestamp(3) with time zone,
	"name_key" text collate "C",
	"social_links_since" timestamp(3) with time zone,
	"version" integer NOT NULL,
	"created_at" timestamp(3) with time zone NOT NULL,
	"updated_at" timestamp(3) with time zone NOT NULL,
	CONSTRAINT "users_id_type_unique" UNIQUE("id","type"),
	CONSTRAINT "users_password_whole" CHECK (("password_hash" is null) = ("password_updated_at" is null)),
	CONSTRAINT "users_second_factor_whole" CHECK (("second_factor_method" is null) = ("second_factor_secret" is null) and ("second_factor_method" is not null or ("second_factor_confirmed_at" is null and "second_factor_last_step" is null and "second_factor_recovery_codes" is null))),
	CONSTRAINT "users_second_factor_values" CHECK ("second_factor_method" in ('totp') and "second_factor_last_step" >= 0),
	CONSTRAINT "users_avatar_whole" CHECK (("avatar_id" is null) = ("avatar_updated_at" is null))
);
CREATE TABLE "logins" (
	"type" text collate "C",
	"login" text collate "C",
	"user_id" text collate "C" NOT NULL,
	CONSTRAINT "logins_pkey" PRIMARY KEY("type","login")
);
CREATE TABLE "tokens" (
	"token_hash" text collate "C" PRIMARY KEY,
	"kind" text NOT NULL,
	"user_id" text collate "C" NOT NULL,
	"address" text NOT NULL,
	"code_hash" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp(3) with time zone NOT NULL,
	"spent_at" timestamp(3) with time zone,
	"created_at" timestamp(3) with time zone NOT NULL,
	CONSTRAINT "tokens_kind" CHECK ("kind" in ('verifyEmail', 'resetPassword', 'secondFactor', 'signInCode', 'magicLink', 'stepUp', 'changeEmail', 'socialFlow', 'passkeyRegistration')),
	CONSTRAINT "tokens_attempts" CHECK ("attempts" >= 0)
);
CREATE TABLE "social_links" (
	"provider" text collate "C",
	"account_id" text collate "C",
	"user_id" text collate "C" NOT NULL,
	"email" text,
	"created_at" timestamp(3) with time zone NOT NULL,
	CONSTRAINT "social_links_pkey" PRIMARY KEY("provider","account_id")
);
CREATE TABLE "passkeys" (
	"credential_id" text collate "C" PRIMARY KEY,
	"user_id" text collate "C" NOT NULL,
	"public_key" text NOT NULL,
	"counter" bigint NOT NULL,
	"transports" text[] NOT NULL,
	"aaguid" text NOT NULL,
	"backup_eligible" boolean NOT NULL,
	"backed_up" boolean NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp(3) with time zone NOT NULL,
	"last_used_at" timestamp(3) with time zone,
	CONSTRAINT "passkeys_counter" CHECK ("counter" >= 0)
);
-- sessions, relations, the indexes, and the foreign key from
-- logins to users, on delete cascade.
```

With `defineJanusTables({ schema: janus })`, it starts with `CREATE SCHEMA "janus"`, and every
name is qualified: `CREATE TABLE "janus"."users"`.

The specs build their database from exactly this: drizzle-kit's own
`generateMigration` over the exported tables, in both layouts. So what your
migration creates is what the conformance suites ran on.

### The choices in it

- **No prefix.** In a database of its own, nothing can collide; beside your
  tables, a PostgreSQL schema keeps them apart, and `pg_dump -n janus` backs
  them up alone. A prefix would do neither.
- **`snake_case` columns.** This follows PostgreSQL's catalog and
  `@softistx/drizzle`'s `timestamps()`, so a query written by hand needs no quotes.
  The records the stores return are camelCase.
- **`text collate "C"` for every key.** The port compares ids, logins and
  types byte for byte. Under a database collation such as `en-US`, `B` sorts
  after `a`, and a page in ascending id order repeats or skips rows.
- **`text`, not `uuid`, for ids.** The core mints UUIDv7s, but a `uuid` column
  would refuse any other id with an error rather than find nothing, and would
  return a different spelling than the one written.
- **`timestamp(3)`.** A JavaScript `Date` has milliseconds. At PostgreSQL's
  default of microseconds, a date written and read back is not the one the
  core wrote.
- **`jsonb` for `fields`.** The core validated them against your schema. Keys
  come back in `jsonb`'s own order; values are unchanged.
- **Logins twice.** They are stored as the `logins` array on the user,
  returned verbatim and in order, and as rows in `logins`, whose primary
  key is the per-type uniqueness. PostgreSQL has no unique index over the
  elements of an array.
- **A second factor in five columns, checked whole.** A method and a secret,
  or neither; a confirmation date, a last step and recovery codes only beside
  them; `totp` the only method, and a last step never negative. The
  secret is opaque to the store and kept byte for byte: `@softistx/janus` seals
  it before the store sees it, so a dump of `users` cannot produce a code.
  Its key id is the second part of the value, so
  `where second_factor_secret like 'v1.<id>.%'` finds the secrets still sealed
  with a key being [rotated out](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/second-factor.md#rotating-the-keys).
- **Recovery codes as a `text[]`, `null` read as `[]`.** Each element is a
  keyed hash the core wrote, never a code, kept in order. No codes — a
  factor with none left, or no factor at all — is `null`, never `{}`. A row
  from before the column existed reads as a factor with no codes, so an
  upgrade rewrites nothing.
- **`attempts` is `not null default 0`**, checked `>= 0`, so the rows an upgrade finds read
  as tokens with no attempt counted yet.
- **No foreign key from sessions and tokens to users.** Deleting a user
  deletes the user; the core deletes the sessions and tokens next, as it does
  when they live in another store.

## Upgrading

A new version of the tables is a migration, like a change to your own. Run
`drizzle-kit generate` after upgrading the package, read what it wrote, and
migrate **before** deploying the code that reads the new columns:

```sh
bun add @softistx/janus-drizzle@latest @softistx/janus@latest
bunx drizzle-kit generate --config drizzle.janus.config.ts
bunx drizzle-kit migrate --config drizzle.janus.config.ts
```

Deployed first, every query on `users` or `tokens` fails with `STORE_FAILED`,
caused by `column "…" does not exist` — or, from 0.4 to 0.5, only a write of
a `stepUp` token, from 0.5 to 0.6 of a `magicLink` token, and from 0.7 to 0.8 of a
`changeEmail` token, caused by
`violates check constraint "tokens_kind"`.

### To 0.2: the second factor and attempts

Every column is added nullable or with a default, so the migration rewrites
no row and existing users read as having no second factor:

```sql
ALTER TABLE "users" ADD COLUMN "second_factor_method" text;
ALTER TABLE "users" ADD COLUMN "second_factor_secret" text;
ALTER TABLE "users" ADD COLUMN "second_factor_confirmed_at" timestamp(3) with time zone;
ALTER TABLE "users" ADD COLUMN "second_factor_last_step" integer;
ALTER TABLE "tokens" ADD COLUMN "code_hash" text;
ALTER TABLE "tokens" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;
ALTER TABLE "users" ADD CONSTRAINT "users_second_factor_whole" CHECK (("second_factor_method" is null) = ("second_factor_secret" is null) and ("second_factor_method" is not null or ("second_factor_confirmed_at" is null and "second_factor_last_step" is null)));
ALTER TABLE "users" ADD CONSTRAINT "users_second_factor_values" CHECK ("second_factor_method" in ('totp') and "second_factor_last_step" >= 0);
ALTER TABLE "tokens" ADD CONSTRAINT "tokens_attempts" CHECK ("attempts" >= 0);
ALTER TABLE "tokens" DROP CONSTRAINT "tokens_kind", ADD CONSTRAINT "tokens_kind" CHECK ("kind" in ('verifyEmail', 'resetPassword', 'secondFactor', 'signInCode'));
```

Those are the statements drizzle-kit writes from the 0.1 tables to the 0.2
ones, in its own order and separated by `--> statement-breakpoint`; with a
PostgreSQL schema of its own, every name is qualified.

### To 0.4: recovery codes

**A migration is required.** One nullable column, and the whole-factor check
extended to it, so the migration rewrites no row and every existing factor
reads as having no recovery codes until its user is given some:

```sql
ALTER TABLE "users" ADD COLUMN "second_factor_recovery_codes" text[];
ALTER TABLE "users" DROP CONSTRAINT "users_second_factor_whole", ADD CONSTRAINT "users_second_factor_whole" CHECK (("second_factor_method" is null) = ("second_factor_secret" is null) and ("second_factor_method" is not null or ("second_factor_confirmed_at" is null and "second_factor_last_step" is null and "second_factor_recovery_codes" is null)));
```

Those are the statements drizzle-kit writes from the 0.3 tables to the 0.4
ones. Re-adding the check validates every row, under a lock on `users` for
the length of one scan; the rows already satisfy it, since the column is new.
Deployed before the migration, every query on `users` fails with
`STORE_FAILED`, caused by `column "second_factor_recovery_codes" does not
exist`.

**Finish the rollout before users hold codes.** An instance still on 0.3
knows four columns: once a user holds recovery codes, its `disable` leaves
them beside a factor removed, and the check refuses the write with
`STORE_FAILED`. Nothing is lost — the call fails, and succeeds on an instance
of 0.4 — but run 0.3 and 0.4 side by side only while no user has been given
codes, which `@softistx/janus` does from `secondFactor.activate` on.

### To 0.5: the step-up kind

**A migration is required.** The check on `tokens.kind` admits `stepUp`, the
challenge of a signed-in user's confirmation — one statement, and no row
rewritten:

```sql
ALTER TABLE "tokens" DROP CONSTRAINT "tokens_kind", ADD CONSTRAINT "tokens_kind" CHECK ("kind" in ('verifyEmail', 'resetPassword', 'secondFactor', 'signInCode', 'stepUp'));
```

That is the statement drizzle-kit writes from the 0.4 tables to the 0.5
ones. Re-adding the check validates every row of `tokens`, under a lock for
the length of one scan; the rows already satisfy it, since the kind is new.
Deployed before the migration, only a step-up request fails: with
`STORE_FAILED`, caused by `new row for relation "tokens" violates check
constraint "tokens_kind"`. An instance still on 0.4 writes no `stepUp`
token, so the two run side by side.

`sessions` gains no column: a step-up moves `authenticated_at`, which is
already there.

### To 0.6: the sign-in link kind

**A migration is required**, the same shape as 0.5's. The check on
`tokens.kind` admits `magicLink`, the token of `@softistx/janus` 0.15's sign-in
link — one statement, and no row rewritten:

```sql
ALTER TABLE "tokens" DROP CONSTRAINT "tokens_kind", ADD CONSTRAINT "tokens_kind" CHECK ("kind" in ('verifyEmail', 'resetPassword', 'secondFactor', 'signInCode', 'magicLink', 'stepUp'));
```

That is the statement drizzle-kit writes from the 0.5 tables to the 0.6
ones. Deployed before the migration, only `magicLink.request` fails: with
`STORE_FAILED`, caused by `new row for relation "tokens" violates check
constraint "tokens_kind"`. An instance still on 0.5 writes no `magicLink`
token, so the two run side by side. No column changes: a link's token is a
row like a reset link's, with `code_hash` null and `attempts` 0.

### To 0.8: the e-mail change kind

**A migration is required**, the same shape as 0.5's and 0.6's. The check on
`tokens.kind` admits `changeEmail`, the token of `@softistx/janus` 0.23's link to
a user's new address — one statement, and no row rewritten:

```sql
ALTER TABLE "tokens" DROP CONSTRAINT "tokens_kind", ADD CONSTRAINT "tokens_kind" CHECK ("kind" in ('verifyEmail', 'resetPassword', 'secondFactor', 'signInCode', 'magicLink', 'stepUp', 'changeEmail'));
```

That is the statement drizzle-kit writes from the 0.7 tables to the 0.8
ones. Deployed before the migration, only the first write of a `changeEmail`
token fails: with `STORE_FAILED`, caused by `new row for relation "tokens"
violates check constraint "tokens_kind"`. An instance still on 0.7 writes no
`changeEmail` token, so the two run side by side. No column changes: the
token's `address` holds the new address and `code_hash` the address it
replaces, keyed by the token's secret.

### To 0.9: an index on `tokens.expires_at`

0.9 implements `tokens.deleteExpiredTokens`, so `auth.collectExpired()` now
deletes lapsed tokens too. The tables gain one index, and **the migration is
recommended, not required**: the adapter runs without it, but then every
collection scans the whole `tokens` table.

```sql
CREATE INDEX "tokens_expires_at" ON "tokens" ("expires_at");
```

That is the statement drizzle-kit writes from the 0.8 tables to the 0.9
ones (`"janus"."tokens"` with a PostgreSQL schema). It rewrites no row, and
deploys before or after the code: an instance still on 0.8 never deletes a
token, so the two run side by side. Three things to know:

- **Drop a hand-made index first.** The earlier advice was to run
  `create index on tokens (expires_at)` yourself; PostgreSQL named it
  `tokens_expires_at_idx`. drizzle-kit does not know it, so it writes
  `tokens_expires_at` beside it and the table keeps two indexes on one column.
  `drop index tokens_expires_at_idx;` in the same migration (`drop index
  janus.tokens_expires_at_idx;` with a schema of their own).
- **`CREATE INDEX` blocks writes while it builds**, and sign-ins write to
  `tokens` (the throttles' counts). On a large table, build it off-peak, or
  build it `CONCURRENTLY` yourself, outside the migration, under the exact
  name `tokens_expires_at` (`create index concurrently tokens_expires_at on
  "janus"."tokens" (expires_at);`, schema-qualified when the tables have a
  schema of their own). It cannot run in the migrator's transaction
  (PostgreSQL error 25001). drizzle-kit compares snapshots, not the database,
  so it still writes the plain `CREATE INDEX`, which would fail with
  `relation "tokens_expires_at" already exists`: edit the generated statement
  to `CREATE INDEX IF NOT EXISTS "tokens_expires_at" …`.
- **The first `collectExpired()` deletes the whole backlog** in one
  statement, every lapsed throttle row since the table was created. Run it
  off-peak the first time.

### To 0.10: the avatar

**A migration is required.** Two nullable columns and a check that a user has
both or neither, so no row is rewritten and every existing user reads as
having no avatar:

```sql
ALTER TABLE "users" ADD COLUMN "avatar_id" text;
ALTER TABLE "users" ADD COLUMN "avatar_updated_at" timestamp(3) with time zone;
ALTER TABLE "users" ADD CONSTRAINT "users_avatar_whole" CHECK (("avatar_id" is null) = ("avatar_updated_at" is null));
```

Those are the statements drizzle-kit writes from the 0.9 tables to the 0.10
ones (`"janus"."users"` with a PostgreSQL schema). Adding the check validates
every row, under a lock on `users` for the length of one scan; the rows
already satisfy it, since the columns are new. On a large table, add it
without the scan and validate afterwards, under the same name, which takes a
lock that lets reads and writes through:

```sql
ALTER TABLE "users" ADD CONSTRAINT "users_avatar_whole" CHECK (("avatar_id" is null) = ("avatar_updated_at" is null)) NOT VALID;
ALTER TABLE "users" VALIDATE CONSTRAINT "users_avatar_whole";
```

Deployed before the migration, every query on `users` fails with
`STORE_FAILED`, caused by `column "avatar_id" does not exist`.

`avatar.set` writes these columns and `avatar.remove` clears them. Apply the
migration before deploying a version that reads or writes users: the columns
are read on every query on `users`, not only when an avatar is set.

### To 0.14: social links and the `socialFlow` kind

**A migration is required only when you turn social login on.** One new
table, `social_links`, which holds the external accounts linked to users (the
optional `socialLinks` slot of `@softistx/janus` 0.38), and the check on
`tokens.kind` admits `socialFlow`, the token of a social sign-in in progress.
Both are additive: no row is rewritten. An application that does not use
social login needs no migration: its schema file keeps exporting the five
tables and `createDrizzleStores` wires no slot. `drizzle-kit generate` will
still show one harmless diff, the `tokens_kind` check admitting `socialFlow`:
apply it or not, it is required only when social login is turned on.

```sql
CREATE TABLE "social_links" (
	"provider" text collate "C",
	"account_id" text collate "C",
	"user_id" text collate "C" NOT NULL,
	"email" text,
	"created_at" timestamp(3) with time zone NOT NULL,
	CONSTRAINT "social_links_pkey" PRIMARY KEY("provider","account_id")
);
CREATE INDEX "social_links_user_id" ON "social_links" ("user_id");
ALTER TABLE "tokens" DROP CONSTRAINT "tokens_kind", ADD CONSTRAINT "tokens_kind" CHECK ("kind" in ('verifyEmail', 'resetPassword', 'secondFactor', 'signInCode', 'magicLink', 'stepUp', 'changeEmail', 'socialFlow'));
```

Those are the statements drizzle-kit writes from the 0.13 tables to the 0.14
ones (`"janus"."social_links"` with a PostgreSQL schema). Three things to know:

- **Export `socialLinks` from your schema file, and pass it in `{ tables }`,
  to turn it on** (`export const { users, logins, sessions, tokens,
  socialLinks, relations } = defineJanusTables();`). The stores wire the slot
  only when the tables you pass have `socialLinks`; with no `{ tables }`, or
  an object without it, the slot is absent and deleting a user queries no
  `social_links`. Without the export, drizzle-kit would not create the table.
- **Apply the migration before deploying the code that passes `socialLinks`**:
  until it is applied, deleting a user fails with `STORE_FAILED`, caused by
  `relation "social_links" does not exist`.
- **Only the first write of a `socialFlow` token fails** against the old
  check, with `STORE_FAILED`, caused by `new row for relation "tokens"
  violates check constraint "tokens_kind"`. An instance still on 0.13 writes
  no such token, so the two run side by side.

### To 0.16: passkeys and the `passkeyRegistration` kind

**A migration is required only when you turn passkeys on.** One new table,
`passkeys`, which holds the WebAuthn credentials registered by users (the
optional `passkeys` slot of `@softistx/janus`), and the check on `tokens.kind`
admits `passkeyRegistration`, the token of a passkey registration in progress.
Both are additive: no row is rewritten. An application that does not use
passkeys needs no migration: its schema file keeps exporting the tables it
has and `createDrizzleStores` wires no slot. `drizzle-kit generate` will still
show one harmless diff, the `tokens_kind` check admitting `passkeyRegistration`:
apply it or not, it is required only when passkeys are turned on.

```sql
CREATE TABLE "passkeys" (
	"credential_id" text collate "C" PRIMARY KEY,
	"user_id" text collate "C" NOT NULL,
	"public_key" text NOT NULL,
	"counter" bigint NOT NULL,
	"transports" text[] NOT NULL,
	"aaguid" text NOT NULL,
	"backup_eligible" boolean NOT NULL,
	"backed_up" boolean NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp(3) with time zone NOT NULL,
	"last_used_at" timestamp(3) with time zone,
	CONSTRAINT "passkeys_counter" CHECK ("counter" >= 0)
);
CREATE INDEX "passkeys_user_id" ON "passkeys" ("user_id");
ALTER TABLE "tokens" DROP CONSTRAINT "tokens_kind", ADD CONSTRAINT "tokens_kind" CHECK ("kind" in ('verifyEmail', 'resetPassword', 'secondFactor', 'signInCode', 'magicLink', 'stepUp', 'changeEmail', 'socialFlow', 'passkeyRegistration'));
```

Those are the statements drizzle-kit writes from the 0.15 tables to the 0.16
ones (`"janus"."passkeys"` with a PostgreSQL schema). Four things to know:

- **On a large `tokens` table, avoid the long lock.** Re-adding the check
  validates every row under a lock on `tokens`. Add it without validating, then
  validate, which does not block writes:

  ```sql
  ALTER TABLE "tokens" DROP CONSTRAINT "tokens_kind", ADD CONSTRAINT "tokens_kind" CHECK ("kind" in ('verifyEmail', 'resetPassword', 'secondFactor', 'signInCode', 'magicLink', 'stepUp', 'changeEmail', 'socialFlow', 'passkeyRegistration')) NOT VALID;
  ALTER TABLE "tokens" VALIDATE CONSTRAINT "tokens_kind";
  ```

- **Export `passkeys` from your schema file, and pass it in `{ tables }`, to
  turn it on** (`export const { users, logins, sessions, tokens, socialLinks,
  passkeys, relations } = defineJanusTables();`). The stores wire the slot only
  when the tables you pass have `passkeys`; with no `{ tables }`, or an object
  without it, the slot is absent. Without the export, drizzle-kit would not
  create the table.
- **`credential_id` is `collate "C"`, and `counter` is a `bigint`.** A
  credential id is compared byte for byte (`Abc` and `abc` are two), and a
  signature counter is an unsigned 32-bit integer, which an `integer` column
  cannot hold above 2^31 - 1. `public_key` is stored verbatim.
- **Apply the migration before deploying the code that passes `passkeys`**:
  until it is applied, the slot fails with `STORE_FAILED`, caused by
  `relation "passkeys" does not exist`, and the first write of a
  `passkeyRegistration` token fails against the old check, caused by `new row
  for relation "tokens" violates check constraint "tokens_kind"`. An instance
  still on 0.15 writes no such token, so the two run side by side.

### To 0.17: invitations

**A migration is required only when you turn invitations on.** One new table,
`invitations`, which holds the invitations of `@softistx/janus`' opt-in
invitations port. It is additive: no row is rewritten. An application that
does not use invitations needs no migration: its schema file does not export
`invitations`, so drizzle-kit creates nothing, and `createDrizzleStores` and
`createDrizzleAdapter` wire nothing for it.

Export `invitations` from your schema file
(`export const { users, logins, sessions, tokens, invitations, relations } =
defineJanusTables();`), then let drizzle-kit generate the migration. It
creates the table with three guarantees held by the database:

- a **unique `code_hash`**: the hash of the invitation's code, so one hash
  finds one invitation;
- a **partial unique index on `(scope, email) where status = 'pending'`**: one
  pending invitation per scope and address;
- `scope`, `email`, `id` and the user-id columns are `collate "C"`, so `Acme`
  and `acme` are two scopes.

Indexes on `(scope, id)` and on `expires_at` serve the scope listing and
`deleteExpiredInvitations`, which PostgreSQL needs since it has no TTL.
**`deleteExpiredInvitations(before)` deletes every status** whose `expires_at` is at or
before `before`, accepted and revoked included. A table holding history imported
with `auth.invitations.importHistory` has rows long past their `expires_at`: do
not schedule it there, or pass a `before` earlier than the oldest of them.

- **Pass `invitations` in `{ tables }` to `createDrizzleInvitations`.** It
  requires it, and only it (`DrizzleAdapterOptions<'invitations'>`): pass the
  whole `defineJanusTables()` result, or `{ invitations }`. The adapter and the
  stores ignore it. See [the entry in troubleshooting](../troubleshooting.md#property-invitations-is-missing-in-type-).
- **Apply the migration before deploying the code that wires
  `createDrizzleInvitations`**: until it is applied, every invitation call
  fails with `STORE_FAILED`, caused by `relation "invitations" does not
  exist`. An instance that does not wire it is unaffected, so the two run side
  by side.

### To 0.18: a `ref` on invitations

**A migration is required if you use invitations**, because the adapter now
reads and writes the column. `invitations` gains a nullable `ref` (the opaque
reference to your own record that `invitations.issue` takes) and an index on
`(scope, ref, id)`. It is additive: no row is rewritten, and existing
invitations read as `ref: null`.

```sql
ALTER TABLE "invitations" ADD COLUMN "ref" text COLLATE "C";
CREATE INDEX "invitations_scope_ref_id" ON "invitations" ("scope", "ref", "id");
```

That is the shape drizzle-kit writes from the 0.17 tables (check its output
for the column type of your tables). Until it is applied, every invitation call
fails with `STORE_FAILED`, caused by `column "ref" does not exist`: apply it
before deploying the new code.

### To 0.19: who acted on an invitation, and its user type

**A migration is required if you use invitations**, because the adapter now
reads and writes the columns. `invitations` gains three nullable columns:
`revoked_by` and `resent_by` (who revoked an invitation and who resent it last,
the `by` of `invitations.revoke` and `invitations.resend`) and `type` (the user
type an invitation is for, which `invitations.issue({ type })` takes when
`invitations.type` lists several), and `invited_by` drops its `NOT NULL`:
`invitations.issue({ …, invitedBy: null })` (an invitation the system issued,
with no user to be the inviter) writes a `null` there. It is additive: no row is
rewritten, existing invitations read as `revokedBy`, `resentBy` and `type`
`null` and keep their inviter, and a `type` of `null` reads as the first type
listed.

```sql
ALTER TABLE "invitations" ADD COLUMN "revoked_by" text COLLATE "C";
ALTER TABLE "invitations" ADD COLUMN "resent_by" text COLLATE "C";
ALTER TABLE "invitations" ADD COLUMN "type" text COLLATE "C";
ALTER TABLE "invitations" ALTER COLUMN "invited_by" DROP NOT NULL;
```

That is the shape drizzle-kit writes from the 0.18 tables (check its output
for the column type of your tables). Until it is applied, every invitation call
fails with `STORE_FAILED`, caused by `column "revoked_by" does not exist`, and
an issue by the system by `null value in column "invited_by"`: apply it before
deploying the new code.

### To 0.21: a device and a last use on sessions

**A migration is required**, because the adapter now reads and writes the
columns: `sessions` gains nullable `device` (the `deviceLabel` a sign-in gave)
and `last_used_at` (moved when `authenticate` renews the session). It is
additive: no row is rewritten, and existing sessions read without `device` and
`lastUsedAt`. The listing (`auth.sessions.list`) uses the existing
`sessions_user_id` index.

```sql
ALTER TABLE "sessions" ADD COLUMN "device" text;
ALTER TABLE "sessions" ADD COLUMN "last_used_at" timestamp with time zone;
```

That is the shape drizzle-kit writes from the previous tables (check its output
for the column types of your tables). Until it is applied, every session call
fails with `STORE_FAILED`, caused by `column "device" does not exist`: apply it
before deploying the new code.

### To 0.22: API keys

**A migration is required only when you turn API keys on.** One new table,
`api_keys`, which holds the keys of `@softistx/janus`' opt-in API key port.
It is additive: no row is rewritten. An application without API keys needs no
migration: its schema file does not export `apiKeys`, so drizzle-kit creates
nothing, and `createDrizzleStores` and `createDrizzleAdapter` wire nothing for
it.

Export `apiKeys` from your schema file
(`export const { users, logins, sessions, tokens, socialLinks, passkeys,
relations, apiKeys } = defineJanusTables();`), then let drizzle-kit generate the migration. The
primary key `id` holds the uniqueness of a key's id; `secret_hash` is the
`sha256` of the secret, so a dump cannot be replayed. Indexes serve the
listings: `(user_id, id)` for one user's keys, a partial
`(bound_type, bound_id, id)` for one object's, and `expires_at` for
`deleteExpiredApiKeys` and the expiry sweep. `scopes`, `bound_type`,
`bound_id`, `expiry_notified_at` and `replaced_by` are nullable.

- **Pass `apiKeys` in `{ tables }` to `createDrizzleApiKeys`.** It requires it,
  and only it (`DrizzleAdapterOptions<'apiKeys'>`): pass the whole
  `defineJanusTables()` result, or `{ apiKeys }`.
- **Apply the migration before deploying the code that wires
  `createDrizzleApiKeys`**: until it is applied, every API key call fails with
  `STORE_FAILED`, caused by `relation "api_keys" does not exist`.
- With `apiKeys: true`, `@softistx/janus-kit` checks `api_keys` at connect.

### To 0.24: a name key on users

**A migration is required**, because the adapter now reads and writes the
column: `users` gains the nullable `name_key` (`text collate "C"`), the display
name folded by the core, and the index `users_type_name_key` on
`(type, name_key)` that `list({ namePrefix })` and `count({ namePrefix })`
scan as a range. Additive: no row is rewritten, and a row without a key reads
without `nameKey`.

```sql
ALTER TABLE "users" ADD COLUMN "name_key" text collate "C";
CREATE INDEX "users_type_name_key" ON "users" ("type", "name_key");
```

That is the shape drizzle-kit writes from the previous tables (check its output
for your tables). Until it is applied, every query on `users` fails with
`STORE_FAILED`, caused by `column "name_key" does not exist`: apply it before
deploying the new code.

**Backfill the users written before.** They are found by name only after their
next write that sets fields. Fold the name field once with SQL (`name` is the
default field; use your `displayName`). It approximates the core's folding
(`lower`, white space collapsed, trimmed, 128 characters, no NFKC), and the
core rewrites the exact key on each user's next fields write:

```sql
UPDATE "users"
SET "name_key" = left(lower(btrim(regexp_replace("fields"->>'name', '\s+', ' ', 'g'))), 128)
WHERE "name_key" IS NULL AND jsonb_typeof("fields"->'name') = 'string';
```

A name with accents or full-width letters that NFKC changes is better
backfilled with a script that calls the same folding as the core, through
`auth.update` of each user's name.

### To 0.25: the methods a session proved

**A migration is required**, because the adapter now reads and writes the
column: `sessions` gains a nullable `amr` (`text[]`, the RFC 8176 methods the
session proved, `session.amr` in `@softistx/janus`), and `tokens` one too (the
methods a second-factor challenge's first factor proved). It is additive: no row
is rewritten, and existing sessions read `amr: []`.

```sql
ALTER TABLE "sessions" ADD COLUMN "amr" text[];
ALTER TABLE "tokens" ADD COLUMN "amr" text[];
```

Until it is applied, every session and token call fails with `STORE_FAILED`, caused by
`column "amr" does not exist`: apply it before deploying the new code.

### To 0.27: service keys

`api_keys` stores keys that belong to an object and have no user, and may never
expire: `user_id` and `expires_at` drop their `not null`, and a `details jsonb`
column holds the free-form JSON of a key. **Apply the migration before you
deploy**: the adapter now reads and writes `details`, so until it runs every
API-key read and insert fails with `STORE_FAILED`, caused by `column
"details" does not exist`, user keys included.

```sql
alter table api_keys alter column user_id drop not null;
alter table api_keys alter column expires_at drop not null;
alter table api_keys add column details jsonb;
```

`drizzle-kit generate` writes the same three statements from the new
`defineJanusTables()`. Rows already there are untouched. An application
without API keys has no `api_keys` table and needs nothing.

### To 0.29: the proof of a phone, opt-in

Nothing to migrate unless a user type of yours has a `phone`
([codes sent to a phone](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/phone-code.md)).
`defineJanusTables()` defines the same tables as before, and `janus()` refuses
a type with a `phone` over them:

```
janus: the user type "member" configures phone and store.users does not keep phoneVerifiedAt (store.users.phoneProof is not true) — …
```

To turn the phone on, define the tables with `{ phone: true }`. Their `users`
gains the nullable `phone_verified_at` (`timestamp(3) with time zone`), when
the user proved their number, and the stores keep it (`users.phoneProof`):

```ts
// src/janus/schema.ts
export const { users, logins, sessions, tokens } = defineJanusTables({ phone: true });
```

```sql
ALTER TABLE "users" ADD COLUMN "phone_verified_at" timestamp(3) with time zone;
```

That is what drizzle-kit writes from the previous tables. Additive: no row is
rewritten, and a row with `null` reads as a phone never proved. Apply it
before deploying the code that passes `{ phone: true }`: until then, every
query on `users` fails with `STORE_FAILED`, caused by `column
"phone_verified_at" does not exist`. Pass the same tables to
`createDrizzleStores(db, { tables })` (or `connectKit`'s `postgres.tables`),
or the stores read the tables without the column and the wiring refusal
stays.

The phone number itself is in `fields` and in `logins`, normalised to E.164
by the core, so no other column is needed. A code sent to a phone is a
`signInCode` token whose `address` is the number: no `tokens` change.

### To 0.30: replacing a service key

`api_keys` gains the nullable `replaced_by` (the id of the key a rotation
replaced this one with), which `apiKeys.rotateOwned` writes and the store reads
back as `replacedBy`. It is additive: no row is rewritten, and a row without it
reads as a key nobody replaced. **Apply the migration before you deploy**: the
adapter now reads the column, so until it runs every API-key read and insert
fails with `STORE_FAILED`, caused by `column "replaced_by" does not exist`, user
keys included.

```sql
alter table api_keys add column replaced_by text collate "C";
```

The column is what `key()` gives every identifier column: `text collate "C"`, so
that ids are compared byte by byte. `drizzle-kit generate` writes the statement
from the new tables. An application without API keys has no `api_keys` table
and needs nothing.

### To 0.31: the relying party of a passkey

`passkeys` gains two nullable columns: `rp_id` (the relying party id the
credential was registered under) and `user_handle` (the WebAuthn user handle it
was created with, base64url). They are for passkeys imported from another
instance (`passkeys.legacyRpIds` of `@softistx/janus`); a row without them is a
passkey of this instance, read exactly as before. It is additive: no row is
rewritten. **Apply the migration before you deploy**: until it runs, every
passkey read and insert fails with `STORE_FAILED`, caused by `column "rp_id"
does not exist`. An application without passkeys has no `passkeys` table and
needs nothing.

```sql
alter table passkeys add column rp_id text, add column user_handle text;
```

### To 0.33: the date older social links are refused from

`users` gains one nullable column, `social_links_since`, written when
`social.unverifiedHolder` of `@softistx/janus` replaces an unverified holder.
It is additive: no row is rewritten. **Apply the migration before you
deploy**: until it runs, every user read and insert fails with `STORE_FAILED`,
caused by `column "social_links_since" does not exist`.

```sql
alter table users add column social_links_since timestamp(3) with time zone;
```

## Collecting lapsed sessions and tokens

PostgreSQL has no TTL. A lapsed session is refused on every read, but it stays
in `sessions` until something deletes it, and so does a lapsed token.
`auth.collectExpired()` deletes every session and every one-time token whose
`expiresAt` has passed, and returns how many in all:

```ts
// Hourly, from whatever runs your scheduled jobs.
const collected = await auth.collectExpired();
console.info(`janus: ${collected} lapsed sessions and tokens deleted`);
```

`expires_at` is indexed on both tables (on `tokens` only once the [0.9
migration](#to-09-an-index-on-tokensexpires_at) is applied), so each is one
indexed `delete`. The
tokens are not few: `@softistx/janus`'s sign-in throttle adds a row per login
tried and per 15-minute window, a login nobody holds included, and its mail
throttle one per flow, address or user and window. A token is deleted spent
or not, once its `expiresAt` has passed and never before; after that a link
answers `TOKEN_UNKNOWN` rather than `TOKEN_EXPIRED`.

## Reading the tables yourself

The tables your schema file exports are ordinary Drizzle tables, for a query
of your own: an admin listing, a report, a data export.

```ts
import { count, eq } from 'drizzle-orm';
import { users } from './janus/schema';

// janusDb: the Drizzle instance over Janus's tables
const [row] = await janusDb
	.select({ patients: count() })
	.from(users)
	.where(eq(users.type, 'patient'));
const patients = row?.patients ?? 0;
```

**Read, never write.** A row written behind the store's back skips its
invariants: the logins' uniqueness, `version`, the password check, and the
sealing of a second factor's secret. Write through
`auth` and `access`.
