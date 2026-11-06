---
'@softistx/janus-mongo': minor
'@softistx/janus-drizzle': minor
'@softistx/janus-kit': minor
---

Add the passkey store to the MongoDB and PostgreSQL adapters. `janus-mongo` gains a `passkeys` collection (unique `credentialId`, `userId` index) wired into `createMongoStores`, and `passkeyRegistration` joins the token kinds; run `syncMongoAdapter(db)` before deploying. `janus-drizzle` gains an opt-in `passkeys` table (`defineJanusTables().passkeys`, wired when `options.tables.passkeys` is passed) and `passkeyRegistration` joins the `tokens_kind` check: the migration is in `docs/guide/migrations.md`. `janus-kit` wires the slot over both.
