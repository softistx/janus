---
'@softistx/janus-oauth': minor
---

Add `OAuthServer.deleteClient(clientId)`: it deletes the client record, then revokes the client's grants and every token it holds (exchanged tokens under another client's grant included), so a token exchange in flight revokes what it stored. It answers whether a record was deleted, and throws a `TypeError` before deleting anything on a store without `revokeClientGrants`. `store.deleteClient` stays a raw record delete that closes no token.
