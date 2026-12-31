# An OAuth server for an MCP server, end to end

This page wires everything the other guides describe into one working
authorization server that protects an MCP endpoint: the authorization-server
(AS) endpoints, `protectedResource()` on the MCP route, the consent screen's
GraphQL, and a MongoDB store. Values written in `example.com` are **yours**:
replace the origins, the paths and the scope names.

## The picture

```text
MCP client ──GET /mcp──────────────▶ MCP route      401 + WWW-Authenticate: resource_metadata=…
           ──GET /.well-known/oauth-protected-resource/mcp──▶ names the AS
           ──GET /.well-known/oauth-authorization-server────▶ AS metadata
           ──POST /register (or a metadata-document client_id)
           ──GET /authorize?…&resource=…──▶ 302 to your consent screen
user       ──consent screen──▶ GraphQL oauthRequest / approveOAuthRequest ──▶ redirectTo (code)
MCP client ──POST /token (code + verifier + resource)──▶ access + refresh token
           ──GET /mcp, Authorization: Bearer …──▶ oauth.authenticate() ──▶ your MCP handler
```

## 1. The store

```ts
import { connectMongo } from '@softistx/mongo';
import { createMongoOAuth, syncMongoOAuth } from '@softistx/janus-oauth-mongo';

// MONGO_URI: your own, and it must point at a replica set (see Traps).
const db = (await connectMongo(process.env.MONGO_URI ?? '')).db;
await syncMongoOAuth(db); // a deployment step: collections, validators, indexes
const store = createMongoOAuth(db);
```

## 2. The server

```ts
import { createOAuthServer } from '@softistx/janus-oauth';

// The public origin and the canonical MCP URL: yours.
const ISSUER = 'https://id.example.com';
const MCP = 'https://api.example.com/mcp';

export const oauth = createOAuthServer({
	auth, // your janus() instance
	store,
	issuer: ISSUER,
	resources: { [MCP]: { scopes: ['read', 'write'] } },
	registration: {
		metadataDocuments: true, // MCP clients identify themselves by a URL
		dynamic: { redirectUris: ['https://chat.example.com/oauth/callback'] }, // the redirect URIs you know
	},
	freshWithin: '5m', // approving needs a recent sign-in
});
```

## 3. The authorization-server endpoints

```ts
import { createOAuthEndpoints } from '@softistx/janus-oauth';

const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' }); // /consent is your screen
for (const { method, path, handler } of endpoints.routes)
	app.on(method, path, (c) => handler(c.req.raw)); // Hono; any router that hands you a Request
```

`authorize` fetches a client's metadata document and `register` stores a
client per call: rate-limit both ([Endpoints and MCP](endpoints.md#rate-limits-to-put-in-front)).

## 4. The MCP route

```ts
import { protectedResource } from '@softistx/janus-oauth';

const mcp = protectedResource({ resource: MCP, issuer: ISSUER, scopes: ['read', 'write'] });

app.get('/.well-known/oauth-protected-resource/mcp', (c) => mcp.metadata(c.req.raw));

app.all('/mcp', async (c) => {
	const who = await oauth.authenticate(c.req.raw, { resource: mcp.resourceUrl });
	if (who === null) return mcp.challenge(); // 401: the client starts the flow
	if (c.req.method === 'POST' && !who.scopes.includes('write')) {
		return mcp.insufficientScope(['write']); // 403: the client asks for more
	}
	return handleMcp(c, who); // your MCP handler; who = { userId, clientId, clientName, grantId, scopes, bound }
});
```

### One route for API keys and OAuth tokens

When the same endpoint also accepts API keys, `bearerCaller` does the
credential resolution: an API key of `accounts` (a `janus()` instance with
`apiKeys`), else an access token `oauth` issued for `resource`.

```ts
import { bearerCaller } from '@softistx/janus-oauth';

const callerOf = bearerCaller({ accounts: auth, oauth, resource: mcp });

app.all('/mcp', async (c) => {
	const caller = await callerOf(c.req.raw);
	if (caller instanceof Response) return caller; // the refusal to send as it is
	if (c.req.method === 'POST' && !caller.scopes.includes('write')) {
		return mcp.insufficientScope(['write']);
	}
	return handleMcp(c, caller); // { kind, id, name, userId, scopes, bound }
});
```

`caller.id` is the key's id or the grant's, `caller.name` the key's name or the
client's (its id when the client is gone), and an unscoped key holds
`mcp.scopes`. `caller.bound` is the object the key or grant acts in, or `null`:
pin the request to it, as the server does not. The refusals are JSON
`{ error, message }` with `Cache-Control: no-store`:

| Status | `error` | When |
| --- | --- | --- |
| 401 | `unauthenticated` | No bearer, or a session bearer; carries the `WWW-Authenticate` challenge |
| 401 | `invalid_token` | A bearer that is no standing key and no good token for this resource; the challenge has `error="invalid_token"` |
| 503 | `unavailable` | A store threw `StoreFailure`; `Retry-After: 5`. Any other error rejects |

### Settings an MCP client expects

```ts
import { createOAuthServer, mcpClientDefaults } from '@softistx/janus-oauth';

const oauth = createOAuthServer({ ...mcpClientDefaults, auth, store, issuer: ISSUER, resources: { [MCP]: { scopes: ['read', 'write'] } } });
```

`mcpClientDefaults` is a frozen `{ lifetimes, registration }`: the default
lifetimes written out, dynamic registration limited to
`MCP_CLIENT_REDIRECT_URIS` (the hosted callbacks of common MCP clients, and
loopback `/callback` and `/oauth/callback` on any port), and metadata documents
fetched only from `MCP_METADATA_DOCUMENT_HOSTS`. Spread your own `registration`
after it to override.

## 5. The consent screen's GraphQL

```ts
import { janusTypeDefs, useJanus } from '@softistx/janus-graphql';
import { oauthResolvers, oauthTypeDefs } from '@softistx/janus-oauth/graphql';
import { createSchema, createYoga } from 'graphql-yoga';

const yoga = createYoga({
	schema: createSchema({
		typeDefs: [janusTypeDefs, oauthTypeDefs, typeDefs], // typeDefs defines Query and Mutation
		resolvers: [
			oauthResolvers({
				oauth,
				scopeLabels: { read: 'Read your data', write: 'Change your data' }, // your wording
				freshWithin: '5m',
			}),
			resolvers,
		],
	}),
	plugins: [useJanus({ auth })],
});
```

The screen at `/consent` reads `request_id` from its URL, asks
`oauthRequest(id)` for the client, the redirect host and the scopes, shows
`client.id` and `redirectHost` (a client's name is whatever it claims), and
calls `approveOAuthRequest(id, scopes, authorizationDetails)` (`authorizationDetails` is the optional subset of the request's RFC 9396 details to allow; with `bound`, see [GraphQL](graphql.md#binding-a-grant-to-an-object)) or `denyOAuthRequest(id)`, then sends
the browser to `redirectTo`. `scopes` may be narrowed, never emptied (`BAD_USER_INPUT`): to refuse, call `denyOAuthRequest`. A session older than `freshWithin` answers
`STEP_UP_REQUIRED`: run your step-up, then call the mutation again. See
[GraphQL](graphql.md).

## Traps

- **The issuer is the public origin.** `issuer` is what the metadata, every
  `iss` and the clients see. Behind a proxy it is the `https:` origin users
  reach, never the internal address. A client rejects a metadata document whose
  `issuer` is not the URL it fetched it from ("issuer mismatch").
  The handler answers only at the well-known path that issuer implies, so keep a
  path prefix intact behind the proxy.
- **The resource is the canonical URL, without a trailing slash.** Resources
  are compared as exact strings: `https://api.example.com/mcp` and
  `https://api.example.com/mcp/` are two resources, and the second is
  `invalid_target` unless you listed it. Use one spelling in `resources`,
  `protectedResource()`, and `authenticate()`. The one tolerance is a
  [query added on refresh](refresh-and-grants.md#resource-on-refresh).
- **Consent requires a fresh session.** `approveOAuthRequest` refuses a
  session older than `freshWithin` with `STEP_UP_REQUIRED` (403). The screen
  must run your step-up and retry, or the user sees a dead end.
- **Refresh rotation needs a Mongo replica set.** The rotation is a
  transaction. On a standalone `mongod` the first refresh fails with a
  `StoreFailure`; a single-node replica set is enough for development
  ([wiring](https://github.com/softistx/janus/blob/develop/packages/janus-oauth-mongo/docs/guide/wiring.md#what-mongodb-must-be)).

When something answers an error, the [troubleshooting page](../troubleshooting.md)
has one entry per message.
