---
"@softistx/janus-oauth": minor
---

No refresh token for a client that cannot use it. A client whose explicit `grantTypes` leaves out `refresh_token` (`['authorization_code']`, or `[DEVICE_GRANT]` alone) gets an access token alone from the code and device grants: the token response has no `refresh_token` key (never `null`), no refresh row is stored, and the `tokenResponse` hook sees `tokens.refreshToken: null`. A client with no list (the default) and a request with no known client still receive one. The refresh grant is unchanged: it still refuses such a client with `unauthorized_client`. A public client under DPoP without the refresh grant gets a bound access token and no refresh token. The store port does not change; a third-party store passes the new conformance case `grants.accessOnly`.

**Type changes that can break a build:**

- `OAuthTokenResponse.refresh_token` becomes optional (`refresh_token?: string`): code that reads it as a `string` must handle `undefined`.
- The `tokenResponse` hook context's `tokens.refreshToken` becomes `string | null`.

**Run-time change:** a client with an explicit `grantTypes` that lacks `refresh_token`, including `[DEVICE_GRANT]` alone, no longer receives a refresh token at sign-in. To keep it, add `'refresh_token'` to the list (in MongoDB: `updateMany({ grantTypes: { $exists: true, $nin: ['refresh_token'] } }, { $addToSet: { grantTypes: 'refresh_token' } })` on `oauthClients` and `oauthPartitionedClients`). Refresh tokens already issued to such clients are not revoked: they expire, and the refresh grant already refused them. Guide: `docs/guide/refresh-and-grants.md`.
