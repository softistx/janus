---
'@softistx/janus-graphql': minor
---

`apiKeys` and `revokeApiKey` use the core's `apiKeys.list(user, { bound })` and
`apiKeys.get(id)` instead of reading the key history themselves: a bound page
is one call of the core, and a revoke reads the key once before and once after.
The `auth` given to `apiKeysResolvers` must have `apiKeys.get`, so it needs the
`@softistx/janus` that adds it.
