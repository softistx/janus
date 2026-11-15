---
'@softistx/janus-oauth-mongo': minor
---

Stores device authorization requests (RFC 8628, #500): `createMongoOAuth` now implements the `device` capability of `@softistx/janus-oauth`, in both the default and the partitioned layout.

- **Run `syncMongoOAuth` (or `syncMongoOAuthPartitioned`) before you deploy**: it creates the `oauthDeviceAuthorizations` collection (`oauthPartitionedDeviceAuthorizations` when partitioned) with a unique index on the user code's hash, an index on `userId`, and a TTL index that drops a request a day after it lapsed. Until it runs, the unique index is missing and two requests could share a user code.
- `deleteUserGrants` also removes the user's device authorizations.
- `purgeMongoOAuthPartition` also empties the partition's device authorizations, and its result gains `deviceAuthorizations` (the count). Code that compares the whole result object must expect the new key.
- A poll that names another client or resource answers `absent` and writes nothing, and an approval is handed over exactly once, even under concurrent polls.
