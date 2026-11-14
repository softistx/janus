---
'@softistx/janus-mongo': minor
---

`createMongoApiKeys` implements the `userBound` capability
(`listUserBoundApiKeys`): one user's keys of a bound object, or the unbound
ones, through the `userId` index, so `apiKeys.list(user, { bound })` is one
read. It needs a `@softistx/janus` with `apiKeys.get` and that capability.
