---
'@softistx/janus-drizzle': minor
---

`createDrizzleApiKeys` implements the `userBound` capability
(`listUserBoundApiKeys`): one user's keys of a bound object, or the unbound
ones, through the `api_keys_user_id` index, so `apiKeys.list(user, { bound })`
is one read. No migration. It needs a `@softistx/janus` with that capability.
