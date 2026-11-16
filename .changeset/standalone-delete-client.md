---
'@softistx/janus-oauth': minor
---

Export `deleteClient(store, clientId, { now })`, the revoking client delete without a server: it deletes the client record, then revokes the client's grants and every token it holds (exchanged tokens included), and answers whether a record was deleted. It throws a `TypeError` before deleting anything on a store without `revokeClientGrants`. `now` (a `Date`, default the current time) stamps the revocations. `OAuthServer.deleteClient` now calls it, with no change in behaviour.
