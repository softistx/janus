---
'@softistx/janus-mongo': patch
---

Type `createMongoStores(db)` with its `passkeys` slot present (`JanusStores & { readonly passkeys: PasskeyStore }`), as the runtime always fills it, so passing it to a configuration that needs a passkey store no longer requires an intersection cast.
