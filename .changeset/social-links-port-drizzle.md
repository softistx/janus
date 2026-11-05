---
'@softistx/janus-drizzle': minor
---

Add the `social_links` table (primary key `(provider, account_id)`, `collate "C"`) and the `socialFlow` token kind, for `@softistx/janus`' optional `socialLinks` slot. `defineJanusTables` returns six tables: export `socialLinks` from your schema file. **A migration is required**, whether or not you use social sign-in, since `createDrizzleStores` wires the slot and deleting a user queries the table. See "To 0.14" in the migration guide.
