---
'@softistx/janus-kit': patch
---

`connectKit` never requires the opt-in `invitations` table: the kit wires no invitation store, so passing the whole `defineJanusTables()` result as `postgres.tables` no longer fails on a database migrated without it.
