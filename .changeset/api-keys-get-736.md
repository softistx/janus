---
'@softistx/janus': minor
---

Add `apiKeys.get(id, { owner? })`, which reads one key by id (`null` for an
unknown id or, with `owner`, another user's key), and a `bound` option on
`apiKeys.list(user, { bound })` that lists one user's keys bound to an object
(`null` for the unbound ones). A new optional `ApiKeyStore` capability,
`userBound` (`listUserBoundApiKeys`, typed `ApiKeyUserBoundMethods`, needs
`bound`), makes the filter one read; a store without it is filtered by the core
reading the user's keys 100 at a time. The conformance suite gains the
`apiKeys.userBound.*` cases and `outage.listUserBoundApiKeys`, skipped for a
store without the capability. `createMemoryApiKeys()` has it.

Fixes #736
