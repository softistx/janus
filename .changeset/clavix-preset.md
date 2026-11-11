---
'@softistx/janus-social': minor
---

Add `clavix(options)`, a preset for a Clavix tenant: it takes the tenant's `issuer` (https) beside the usual credentials, reads the account from the ID token like `oidcProvider`, and takes an optional fixed step-up. `acrValues` and `maxAge` are sent as `acr_values` and `max_age`, and the sign-in is refused (`PROVIDER_ERROR`, reason `refused`) unless the ID token's `acr` is one of `acrValues` and its `auth_time` is no older than `maxAge` seconds.
