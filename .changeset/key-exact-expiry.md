---
'@softistx/janus': minor
---

`apiKeys.createService` and `apiKeys.rotateOwned` take `expiresAt: Date`, an exact expiry instant, in place of `lifetime` (never both). It must be a valid date after now (`API_KEY_INVALID`, `field: 'expiresAt'`); janus sets no window, the application checks its own. `rotateOwned` with neither keeps the old key's expiry (an exact date to the millisecond, or never); a `lifetime` still counts from now. Stores need no change: they write the record's `expiresAt`.

`CreateServiceKeyInput` and `RotateServiceKeyInput` are now unions: an `interface … extends` of either moves to `CreateServiceKeyBase & ({ lifetime } | { expiresAt })` (and `RotateServiceKeyBase` likewise); both bases are exported. `rotateOwned` with neither field is no longer refused, except for a never-expiring key when `lifetimes` has no `'never'`.
