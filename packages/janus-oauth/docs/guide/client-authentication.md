# Client authentication

A client proves who it is at the token, revocation and introspection endpoints
in one of two ways, named by `token_endpoint_auth_method`:

| Method | For | How it proves itself |
| --- | --- | --- |
| `none` (the default) | Public clients: a browser app, a native app, an MCP client | `client_id` in the form body. PKCE `S256` is the proof of the code |
| `client_secret_basic` | Confidential clients: a back end that can keep a secret | `Authorization: Basic base64(client_id:client_secret)` (RFC 6749 §2.3.1), each part form-urlencoded first |

PKCE stays required on every flow, for both. `client_secret_post` (the secret in
the body) and `private_key_jwt` are not offered: a `client_secret` parameter is
`invalid_client`, never ignored.

## Make a confidential client

The secret is minted by the server, shown **once**, and kept nowhere: the store
holds `sha256(secret)` (`hashOAuthSecret`) in `secretHash`, the same hash as
codes and tokens, compared in constant time. A random 256-bit secret does not
need a slow hash.

```ts
// From your own code (an admin screen, a seed)
const { client, clientSecret } = await oauth.createClient({
	name: 'Back office',
	redirectUris: ['https://office.example.com/callback'],
	tokenEndpointAuthMethod: 'client_secret_basic',
});
// clientSecret is a string here and nowhere else; store it where the client runs.
// Without tokenEndpointAuthMethod the client is public and clientSecret is null.
```

Through RFC 7591 (`registration.dynamic` on), send
`"token_endpoint_auth_method": "client_secret_basic"`: the answer carries
`client_secret` and `client_secret_expires_at: 0`, once, with `Cache-Control:
no-store`. `oauth.createClient()` throws a `TypeError` for a name or redirect URI
the rules refuse (the caller is your code).

A secret you lose is not recoverable: create the client again, or write a new
`secretHash` with `store.upsertClient()`.

## The endpoints

`createOAuthEndpoints()` reads the Basic header for you: nothing to wire. A
confidential client authenticates the same way at all three:

```http
POST /token
Authorization: Basic Y2xpZW50LTE6czNjcmV0
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code&code=...&redirect_uri=...&code_verifier=...&resource=...
```

| Request | Answer |
| --- | --- |
| A confidential client with the right secret | The normal answer |
| A confidential client with a wrong secret, or no Basic header | 401 `invalid_client` with `WWW-Authenticate: Basic realm="oauth"`. A code is **not** spent by a failed authentication |
| A public client that sends a Basic header or a `client_secret` | 401 `invalid_client`: it must not hold a secret |
| A Basic header for an unknown client | 401 `invalid_client`, the same description as a wrong secret |
| A Basic header it cannot read, or another scheme (`Bearer`) | 401 `invalid_client` |
| A `client_id` in the body that differs from the Basic header's | 400 `invalid_request` |

`POST /par` ([Pushed authorization requests](par.md)) authenticates the same way: a confidential client sends its Basic header, a public client sends `client_id` in the body, and a wrong secret is a 401 `invalid_client` before anything is stored.

Without the HTTP layer, hand the decoded credentials in:

```ts
import { basicCredentials } from '@softistx/janus-oauth';

const credentials = basicCredentials(request); // null without an Authorization header
await oauth.exchange(params, credentials);
await oauth.revoke(params, credentials);
const client = await oauth.authenticateClient(params, credentials); // OAuthClientInfo | null
```

`authenticateClient()` answers the client without its `secretHash`
(`{ id, name, redirectUris, tokenEndpointAuthMethod }`), or `null` for a
`client_id` no client has when no credentials were sent; the grant checks then
refuse it as before, with the one uniform answer.

To read a client without authenticating it (an endpoint that needs its registered URIs, such as RP-Initiated Logout), use `oauth.client(clientId)`: the same public `OAuthClientInfo`, `null` for an unknown client, and `invalid_client` when a metadata document client cannot be refetched. See [`OAuthServer.client()`](registration.md#post-logout-redirect-uris).

## The client credentials grant

A machine client authenticates at `/token` with the same Basic header and asks for a token of its own with `grant_type=client_credentials`: see [Client credentials](client-credentials.md). Only `client_secret_basic` is supported (not `client_secret_post` or `private_key_jwt`), and a public client is refused with `invalid_client` even when its record lists the grant.

## Introspection requires a confidential client

`POST /introspect` (RFC 7662) answers only a caller that authenticated as a
**confidential client** with `client_secret_basic`: no Basic header, a public
client or a wrong secret is a 401 `invalid_client` and nothing is introspected.
Your `introspection.authorize` hook runs **after** that and now receives the
authenticated client as its second argument, so it can decide which resources
that client may ask about:

```ts
const endpoints = createOAuthEndpoints(oauth, {
	consentUrl: '/consent',
	introspection: {
		authorize: (request, client) =>
			client.id === mcpGatewayId ? { resources: [mcpUrl] } : false,
	},
});
```

A one-argument hook keeps compiling and running. What changes for an existing
deployment: the hook can no longer authenticate the caller by the
`Authorization` header itself (it carries the Basic credentials); create a
confidential client for each resource server and let it send its secret there.
The metadata announces `introspection_endpoint_auth_methods_supported:
["client_secret_basic"]`.

## Metadata

`token_endpoint_auth_methods_supported` and
`revocation_endpoint_auth_methods_supported` are `["none", "client_secret_basic"]`.

## Traps

- The secret is shown once. Nothing in the store, a log of the store's records or the
  GraphQL layer can give it back; `OAuthClientInfo` never carries `secretHash`.
- Open dynamic registration (`'open'`) can now mint confidential clients. Their
  redirect URIs are checked like any other; the secret grants nothing a public
  client's PKCE flow does not, but it does make `introspect` reachable by whoever
  registers: the `authorize` hook is what limits it.
- A client whose record has `tokenEndpointAuthMethod: 'client_secret_basic'` and
  no `secretHash` can never authenticate (it is refused, not treated as public).
- A client's secret has no expiry. Rotate by creating a client and revoking the old one's grants.
- Delete a client with `oauth.deleteClient(clientId)`: it removes the record, then revokes the client's grants and every token it holds, exchanged tokens included (`true` when a record was deleted). Code that holds only a store calls `deleteClient(store, clientId, { now })` from `@softistx/janus-oauth`, the same delete without a server. `store.deleteClient()` alone is a raw record delete. A deleted client is treated as unknown: with no credentials
  the token endpoint refuses its leftover codes and tokens with `invalid_grant`.
- An existing `/introspect` caller that is not a confidential client now gets 401 `invalid_client`, before your `authorize` hook runs.
- Behind a proxy, keep the `Authorization` header: some strip it on a route it does not know.

See [Troubleshooting](../troubleshooting.md#client-authentication) for each
error.
