---
'@softistx/janus-mongo': minor
---

Add the `socialLinks` collection (unique `providerAccount` index on `{ provider, accountId }`) and the `socialFlow` token kind, for `@softistx/janus`' optional `socialLinks` slot. `createMongoStores` wires the slot and `janusCollections` gains the definition. **Run `syncMongoAdapter(db)` before deploying**: the previous validator refuses a `socialFlow` token.
