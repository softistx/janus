---
"@softistx/janus-oauth": minor
---

A client's `grantTypes` is now enforced on the authorization code and refresh grants, as it already was on the device grant. `/authorize` and the `authorization_code` grant answer `unauthorized_client` ("this client is not registered for the authorization code grant") for a client whose list leaves out `authorization_code`; the `refresh_token` grant answers it ("… the refresh token grant") for a client whose list leaves out `refresh_token`. Both refuse before anything is spent: the code is not consumed and the refresh token is not rotated. A client with no list still takes `authorization_code` and `refresh_token`; the device grant is still never implied. `createClient` (`TypeError`) and dynamic registration (`invalid_client_metadata`) now refuse a list with neither `authorization_code` nor the device URN (`[]`, `['refresh_token']`), which could use no grant. The store conformance suite gains `clients.grantTypesRoundTrip`.

**Breaking:** an explicit `grantTypes` list is taken as written, so a stored client whose list lacks `refresh_token` can no longer refresh: `['authorization_code']`, and every device client registered with `[DEVICE_GRANT]` alone (a refresh token is still minted for it, but cannot be redeemed). A client whose list lacks `authorization_code` can no longer start the code flow.

- Stored clients whose list is `[]` or `['refresh_token']` (accepted before by `createClient`, and by dynamic registration with `redirect_uris`) now lose every grant.
- `createClient` (`TypeError`) and dynamic registration (`invalid_client_metadata`) refuse those lists from now on.

**Run-time change:** a refresh by such a client answers `unauthorized_client` (HTTP 400) where it answered a new token pair; `/authorize` redirects to the client's redirect URI with `error=unauthorized_client`. Clients with no list, or a list that names the grant, are unchanged.

**Migrating:** add `refresh_token` to the explicit lists of the stored clients (the snippet only touches clients that have an explicit list; a client with no list is unchanged).

```ts
const client = await store.findClient(id);
if (client?.grantTypes !== undefined && !client.grantTypes.includes('refresh_token'))
	await store.upsertClient({ ...client, grantTypes: [...client.grantTypes, 'refresh_token'] });
```

It only touches clients with an explicit list. A stored `[]` or `['refresh_token']` has no usable grant: set `['authorization_code', 'refresh_token']` on it instead, or clear `grantTypes`.

For `@softistx/janus-oauth-mongo`, once, on both collections, in this order:

```js
// 1. Stored lists that could use no grant ([] or ['refresh_token']): give them the default grants
//    (or $unset grantTypes to return to the default).
for (const name of ['oauthClients', 'oauthPartitionedClients'])
	db[name].updateMany(
		{ grantTypes: { $exists: true, $nin: ['authorization_code', 'urn:ietf:params:oauth:grant-type:device_code'] } },
		{ $addToSet: { grantTypes: { $each: ['authorization_code', 'refresh_token'] } } },
	);
// 2. Explicit lists that lack refresh_token: add it.
for (const name of ['oauthClients', 'oauthPartitionedClients'])
	db[name].updateMany(
		{ grantTypes: { $exists: true, $ne: [], $nin: ['refresh_token'] } },
		{ $addToSet: { grantTypes: 'refresh_token' } },
	);
```

New device clients list `[DEVICE_GRANT, 'refresh_token']` when the device refreshes.
