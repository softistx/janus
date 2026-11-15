---
'@softistx/janus-oauth-mongo': minor
---

Stores device authorization requests (RFC 8628, #500): `createMongoOAuth` now implements the `device` capability of `@softistx/janus-oauth`, in both the default and the partitioned layout.

- **Run `syncMongoOAuth` (or `syncMongoOAuthPartitioned`) before you enable the device grant**: it creates the `oauthDeviceAuthorizations` collection (`oauthPartitionedDeviceAuthorizations` when partitioned) with a unique index on the user code's hash, indexes on `userId`, `grantId` and `clientId`, and a TTL index that drops a request a day after it lapsed. It also widens the clients validator to the device grant type: without it, storing a client that lists `urn:ietf:params:oauth:grant-type:device_code` fails with a document validation error (code 121), and two requests could share a user code.
- **Revoking spends device approvals**: `revokeGrant`, `revokeUserGrants`, `revokeClientGrants` and `revokeGrantsByResource` spend the approved, unconsumed device authorizations of what they revoke as `denied` (and `revokeGrant` honours `spare`), so a held code polls `access_denied`.
- `deleteUserGrants` also removes the user's device authorizations.
- `purgeMongoOAuthPartition` also empties the partition's device authorizations, and its result gains `deviceAuthorizations` (the count). Code that compares the whole result object must expect the new key.
- A poll that names another client or resource answers `absent` and writes nothing, and an approval is handed over exactly once, even under concurrent polls.
