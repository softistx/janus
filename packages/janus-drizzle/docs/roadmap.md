# Roadmap

Where `@softistx/janus-drizzle` is heading. It shows a direction, not a
commitment: there are no dates here, and the only number is the version
something shipped in.

## Now

Nothing yet.

## Next

Nothing yet.

## Later

Nothing yet.

## Not planned

- **MySQL and SQLite.** `@softistx/drizzle` is PostgreSQL only, and so is this
  adapter: the tuple constraint, `for update` and `collate "C"` are
  PostgreSQL's.
- **PostgreSQL before 15.** The tuple constraint needs `unique nulls not
  distinct`.
- **Creating the tables from the store.** Your migrations create them, from
  the exported tables. The stores never create anything per request.
- **Retrying a transaction for you.** A write is idempotent, so retry it
  yourself, on your own terms.
- **Error classes of its own.** The adapter throws `@softistx/janus`'s classes,
  which is why `@softistx/janus` is a required peer and never a dependency:
  `instanceof StoreFailure` has to hold in your code.
- **`moduleResolution: "nodenext"`.** Like `@softistx/janus`, the package imports
  without extensions and resolves as Bun and every bundler do. Use
  `"moduleResolution": "bundler"`.

## Shipped

- **The proof of a phone, opt-in** — 0.29.0. `defineJanusTables({ phone: true })` adds the nullable `users.phone_verified_at`, and the stores over those tables keep `phoneVerifiedAt` (`users.phoneProof`), for a user type signing in with a code sent to its phone. The default tables are unchanged: no migration without it ([To 0.29](guide/migrations.md#to-029-the-proof-of-a-phone-opt-in)). [#1063](https://github.com/softistx/janus/issues/1063)
- **Display-name search** — 0.24.0. `listUsers` and `countUsers` take `namePrefix`, a `like 'prefix%'` over the new nullable `users.name_key` (`collate "C"`), served by the `users_type_name_key` index. A migration is required ([To 0.24](guide/migrations.md#to-024-a-name-key-on-users)). [#842](https://github.com/softistx/janus/issues/842)
- **API key store** — 0.22.0. `createDrizzleApiKeys` and an opt-in `api_keys` table, with the `bound` and `expiryNotice` capabilities and `deleteExpiredApiKeys`; every conditional write is one statement. An application without API keys exports and migrates nothing; apply the migration before wiring it.
- **Invitation store** — 0.17.0. `createDrizzleInvitations` and an opt-in `invitations` table (unique `code_hash`, one pending invitation per scope and address), so invitations work on PostgreSQL. An application without invitations exports and migrates nothing; apply the migration before wiring it. From 0.18, a nullable `ref` column and an index on `invitations` (a migration; see the migrations guide). From 0.19, nullable `revoked_by`, `resent_by` and `type` columns (a migration). `invited_by` is nullable too, for an invitation the system issued (`invitedBy: null`; the same migration section).
- **Passkey store** — 0.16.0. The `passkeys` table and the `passkeyRegistration` token kind, so passkeys work on PostgreSQL. The stores wire the slot only when the tables you pass include `passkeys`; apply the migration first.
- **Social login** — 0.14.0. The `social_links` table (primary key `(provider, account_id)`) and the `socialFlow` token kind, so sign-in with Google, GitHub and Microsoft works on PostgreSQL. The stores wire the slot only when the tables you pass include `socialLinks`. [#359](https://github.com/softistx/janus/issues/359)
- **Moved to `@softistx` on GitHub Packages** (0.13.0) — formerly
  the `@nxgt` scope on npm; same names under the new scope, published privately.

- **Lapsed tokens collected, v0.9.0** — for `@softistx/janus` 0.25:
  `tokens.deleteExpiredTokens` is one `delete … where expires_at <= …
  returning`, so `auth.collectExpired()` deletes lapsed tokens, the
  throttles' counts included, beside the sessions. A migration is
  recommended: drizzle-kit writes one `CREATE INDEX` on `tokens.expires_at`,
  and without it the delete scans the table.
- **Several users in one statement, v0.7.0** — for `@softistx/janus` 0.18:
  `users.findUsers` is one `select … where id in (…)`, so
  `auth.<type>.findMany(ids)` reads a list of up to 100 ids in one round
  trip instead of one `find` per id. No migration: the primary key serves it.
- **The e-mail change kind, v0.8.0** — for `@softistx/janus` 0.23: the
  `tokens_kind` check admits `changeEmail`, the token of a link sent to a new
  address — a migration drizzle-kit writes as one statement, rewriting no
  row.
- **The sign-in link kind, v0.6.0** — for `@softistx/janus` 0.15: the
  `tokens_kind` check admits `magicLink`, the token of a link that signs a
  user in — a migration drizzle-kit writes as one statement, rewriting no
  row.
- **The step-up kind and `reauthenticateSession`, v0.5.0** — for
  `@softistx/janus` 0.12: `reauthenticateSession` is one `update … where
  revoked_at is null returning`, and the `tokens_kind` check admits
  `stepUp` — a migration drizzle-kit writes as one statement, rewriting no
  row.
- **Recovery codes on a second factor, v0.4.0** — for `@softistx/janus` 0.10:
  `users` gains `second_factor_recovery_codes`, a nullable `text[]` of the
  codes' keyed hashes, read in order and `null` as `[]`, and the
  `users_second_factor_whole` check keeps them to a row with a factor. A
  migration, generated by drizzle-kit, adds the column without rewriting a
  row.
- **A user's tokens spent in one statement, v0.3.0** — for `@softistx/janus`
  0.7: `spendUserTokens(userId, kind, at, except?)` spends the unspent
  tokens of one user and kind — but `except` — in one `update`, and passes
  the four new conformance cases. No migration: it reads the `user_id` column `deleteUserTokens`
  already filters on.
- **A second factor on a user, and attempts counted on a token, v0.2.0** —
  for `@softistx/janus` 0.4: `users` gains the four `second_factor_*` columns,
  `tokens` gains `code_hash` and `attempts`, and `countAttempt` counts an
  attempt at a code in one conditional `update`. A migration, generated by
  drizzle-kit, adds them without rewriting a row.
- **The first release, v0.1.0.** Both sides of `@softistx/janus` over one
  PostgreSQL database, on Drizzle; the adapter passes both conformance suites
  on PostgreSQL 17 and PGlite. `defineJanusTables({ schema? })` puts the tables
  in a database or a schema of their own, with no prefix, and the factories
  take the tables your schema file exports, so the stores query exactly what
  your drizzle-kit migration created.
