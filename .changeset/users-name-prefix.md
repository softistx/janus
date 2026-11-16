---
'@softistx/janus': minor
'@softistx/janus-mongo': minor
'@softistx/janus-drizzle': minor
---

Search users by display name: `auth.list({ namePrefix })` and `auth.count({ namePrefix })` keep the users whose name starts with the prefix, case-insensitively and as plain text, beside `emailPrefix` (both must hold). The cursor is the last id, as with `emailPrefix`: pass the same filters with every page. The name is the schema field `displayName` names (`name` when absent), folded by the core (NFKC, lowercase, white space collapsed, first 128 characters) into a new optional `nameKey` on the user record, and searched from an index: `(type, nameKey)` in `@softistx/janus-mongo` (created by `syncMongoStores`) and `users_type_name_key` over a new nullable `name_key` column in `@softistx/janus-drizzle` (**a migration is needed**, and a backfill for users written before). A store of your own gains `UserFilter.namePrefix`, `UserRecord.nameKey` and `UserPatch.nameKey`, and two conformance cases (`users.namePrefix`, `users.nameKeySlot`) carry them; upgrade the adapters with the core, since an adapter that ignores `namePrefix` lists everyone.
