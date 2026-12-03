# Export users for a Clavix import

`clavix-export` is a command shipped with `@softistx/janus-social`. It reads the
users of a janus store and writes the JSON Lines file that Clavix's
`users:import` reads, so an application leaving embedded janus for Clavix runs
one command instead of writing an export script. The Mongo store
(`@softistx/janus-mongo`) is the first one supported.

## Run it

The command runs on Bun (its `#!` line is `bun`), so use `bunx`. It only reads the database.

Freeze writes first, then, in the application's container (or any place that
reaches the database), with the Mongo URL in the environment:

```sh
MONGO_URL=mongodb://db.internal:27017/app bunx clavix-export users.jsonl
```

It needs the Mongo packages the application already has, next to
`@softistx/janus-social`: `@softistx/janus-mongo`, `@softistx/mongo` and
`mongodb` (optional peers, loaded only by this command).

| Option | Default | Meaning |
| --- | --- | --- |
| `<output-file>` | required | Where to write. Created with mode `0600`, never over an existing file. |
| `--type <name>` | `user` | The janus user type to export. |
| `--email-field <name>` | `email` | The field of that type holding the address. |
| `--name-field <name>` | `name` | The field holding the display name. |
| `--mfa-report <file>` | none | Also writes the `externalId` of each exported user holding an active second factor, one a line (mode 0600, never over an existing file, no secret). |
| `--partition <name>` | none | The partition of a store created with `createMongoStores(db, { partition })`. |
| `--mongo-env <name>` | `MONGO_URL` | The environment variable holding the Mongo URL. |

Exit codes: `0` done, `1` failed or refused, `2` bad arguments.

## What it writes

One object a line, in the order of the janus ids:

```json
{"externalId":"01900000-0000-7000-8000-000000000001","id":"01900000-0000-7000-8000-000000000001","email":"ada@example.com","emailVerified":true,"name":"Ada Lovelace","passwordHash":"$scrypt$ln=14,r=8,p=1$…$…"}
```

- `externalId` is the janus user id. `id` is the same id when it is a lowercase
  UUID v7, which Clavix then keeps as the user id, so the `sub` of its tokens stays
  the id your records are keyed on. Any other id (a v4, say) is exported with
  `externalId` only and **not skipped**: Clavix mints a new `sub`, and the
  `mapping.jsonl` of `users:import` links it to the old id, so re-key your records
  from it. The summary counts these as "without kept id".
- `email` is trimmed; an address longer than 254 characters is skipped.
- `name` is trimmed and cut to 200 characters; a blank name is left out.
- `emailVerified` is whether the user had verified the address.
- `passwordHash` is the stored hash as is, only when it is a format Clavix
  accepts, within its bounds:
  - janus's scrypt: `ln` 10-20, `r` 1-32, `p` 1-16, `2^ln * r * p <= 2^20`;
  - argon2id or argon2i (the default of `Bun.password`): `v=19`, `m` from
    `8 * p` to 65536, `t` 1-4, `p` 1-4;
  - bcrypt (`$2a$`, `$2b$`, `$2y$`): cost 4-11;
  - at most 512 characters.

  Clavix verifies an argon2 or bcrypt hash at the user's first sign-in and
  rewrites it as scrypt. Any other hash (an out-of-bounds argon2 such as
  `m=131072`, a bcrypt of cost 12, another scheme) is left out, counted as
  "not importable", and the user signs in by code or link, or resets.
- **A second factor does not travel** (read this before the import).
  `users:import` cannot carry a janus second factor (TOTP) over. A user who held
  an active one (a TOTP confirmed with a first code; an enrolment never
  confirmed does not count) is exported like the others and counted as "with a
  second factor". In Clavix they sign in with their password alone until they
  enrol again, **unless the tenant requires a second factor: require it on the
  tenant before the import**. `--mfa-report <file>` writes their `externalId`s,
  one a line (mode 0600, never over an existing file, no secret, no recovery
  code), so the app can tell them to enrol again.
- A disabled user, a user with no usable address in the field and a repeated
  address (any case; the first in id order is kept) are **skipped**, and
  counted by reason.

The store is read in pages of 200 and each row is written as it is read, so
memory holds a page and the set of addresses, never the users.

## What it prints

Counts only, on stdout, never an address, id, name or hash:

```text
clavix-export: 1204 exported (1180 with a password, 24 without, 31 unverified); 7 skipped (5 disabled, 1 no or invalid e-mail, 1 duplicate e-mail); 2 hash(es) not importable, exported without a password; 3 without kept id (re-key from mapping.jsonl); 12 with a second factor (they enrol again in Clavix; require it on the tenant first)
```

On a failure it prints `clavix-export: failed` (or the reason of a refusal such
as an existing output file) and removes the partial file. A run stopped by a signal (Ctrl-C, a kill) leaves its partial file: delete it before running again. The driver's own
message is never printed, since it can carry the connection string.

Keep the file off the repository and delete it after the import: it holds
addresses and password hashes. Then verify and import as Clavix's guide says
(`wc -l users.jsonl` against the accounts you meant to move).
