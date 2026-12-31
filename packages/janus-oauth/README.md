# @softistx/janus-oauth

An OAuth 2.1 authorization server for [`@softistx/janus`](https://github.com/softistx/janus/tree/develop/packages/janus),
as an add-on package: `@softistx/janus` itself does not change. Your application
keeps its sign-in and its consent screen; this package keeps what the
protocol needs to remember.

> Replace what is written with `example.com` (the origins, the paths, the
> scope names) with your own: each snippet below says so where a value is
> yours. The whole recipe, store to consent screen, is in
> [An MCP server, end to end](docs/guide/oauth.md).

```ts
import { createMemoryOAuthStore, hashOAuthSecret, mintOAuthSecret } from '@softistx/janus-oauth';

const store = createMemoryOAuthStore();
const now = new Date();
const [grantId, userId, clientId] = ['grant-1', 'user-1', 'client-1']; // yours: the ids of your records

// A secret is shown to its owner once; the store only ever sees its hash.
const token = mintOAuthSecret();
await store.insertAccessToken({
	tokenHash: hashOAuthSecret(token),
	grantId, userId, clientId,
	resource: 'https://api.example.com/mcp',
	scopes: ['read'],
	createdAt: now,
	expiresAt: new Date(now.getTime() + 3_600_000),
	revokedAt: null,
});
```

## Install

Public on npmjs:

```sh
bun add @softistx/janus-oauth @softistx/janus
bun add -d typescript
```

Two peers are required: `@softistx/janus` — the exact range is in
`peerDependencies` — and `typescript` (6 or 7). `@softistx/janus-graphql` and
`graphql` are optional: install them to use `@softistx/janus-oauth/graphql`. `@softistx/janus` is a **peer**, so
one copy of it defines `StoreFailure`. Its types resolve under
`"moduleResolution": "bundler"` and `"nodenext"`. It uses `node:crypto`: Bun or Node.

## Subpaths

| Import | What it holds |
| --- | --- |
| `@softistx/janus-oauth` | **The HTTP surface**: `createOAuthEndpoints()` (metadata, authorize, token, register, revoke, device authorization, pushed authorization request handlers and their `routes`), `protectedResource()` (RFC 9728 metadata, `challenge()`, `insufficientScope()`), `OAuthHandler`; **bearer callers**: `bearerCaller()` (`BearerCaller`, `ServiceKeyCaller`, `BearerCallerOf`, `BearerCallerOptions`, `BearerServiceCallerOptions`, `BearerAccounts`, `BearerServiceAccounts`, `BearerApiKey`, `BearerServiceKey`), `mcpClientDefaults`, `MCP_CLIENT_REDIRECT_URIS`, `MCP_METADATA_DOCUMENT_HOSTS`; **the flow**: `createOAuthServer()`, `OAuthApprovalReceipt` (with `OAuthApprovalState` and `OAuthApprovalUndoOutcome`, for `oauth.grants.undoApproval()`), `oauth.revokeSession(sid)` (`OAuthSessionRevocation`, `OAuthSessionRevocationCounts`: end what one sign-in session holds; [guide](docs/guide/refresh-and-grants.md#ending-a-session)), `OAuthBound`, `OAuthGrantListOptions`, `OAuthError`, `NoSigningKeyError`, the device grant (`oauth.authorizeDevice()`, `deviceRequest()`, `approveDevice()`, `denyDevice()`, `exchangeDeviceCode()`) and `s256Challenge()` (the PKCE challenge of a verifier, for clients and specs); **registration**: `oauth.registration` and `oauth.registerClient()`, `createClientMetadataFetcher()` (with `ClientMetadataFetcher`), `ClientMetadataError` (with `MetadataFailure`), `CheckedAddresses` (what an injected metadata transport is handed), `createGuardedFetch()` (with `GuardedFetchOptions`: an `https:` `fetch` that resolves, refuses non-public addresses and connects only to the checked ones, for any outbound call to a URL a third party chose), `isMetadataClientId()`, `isPublicAddress()`, `redirectUriProblem()`, `backchannelUriProblem()`, `redirectUriAllowed()` and `redirectUriMatches()` (the redirect URI rules, the back-channel logout URI rule, the registration list match and the `authorize` match with loopback any-port); **the store**: the `OAuthStore` port and its record types (`OAuthGrantSummary` and `OAuthGrantReadOptions` for a grant that is partly unreadable), `createMemoryOAuthStore()`, `assertOAuthStore()`, `OAUTH_STORE_METHODS` (the required method names), `hashOAuthSecret()` and `mintOAuthSecret()`; **signing keys**: the `SigningKeyStore` port with `createMemorySigningKeys()`, `assertSigningKeyStore()`, `rotateSigningKeys()`, `DEFAULT_SIGNING_ALG` (`'ES256'`, what it generates by default), `publicJwks()`, `publicMembers()` (the public members of a JWK, for adapters) and their types |
| `@softistx/janus-oauth/graphql` | **GraphQL for the consent and connected-applications screens**: `oauthTypeDefs`, `oauthAdminTypeDefs` (also `graphql/oauth.graphqls` and `graphql/oauth-admin.graphqls`), `oauthResolvers()` with `OAuthResolversOptions`, `OAuthResolvers` (every field typed as a GraphQL resolver, see the [guide](docs/guide/graphql.md#wrapping-a-resolver)), `OAuthDecisionView` and the other result types (`OAuthRequestView`, `OAuthConnectedAppView`, `OAuthDeviceRequestView`, `OAuthClientView`, `OAuthScopeView`), `OAuthFieldResolver`, `ApproveOAuthRequestArgs`, `ApproveOAuthDeviceRequestArgs`, `OAuthViewerQueryResolvers`, `OAuthViewerMutationResolvers`, `OAuthAdminResolvers`, `OAuthGraphQLContext`, `OAuthGraphQLServer`, `OAuthBoundOptions` and `OAuthViewer`. Needs the optional peers `@softistx/janus-graphql` and `graphql` |
| `@softistx/janus-oauth/conformance` | **For store adapters**: the suite an `OAuthStore` runs, and the one a `SigningKeyStore` runs |

## Usage

### The authorization-code flow

```ts
import { createMemoryOAuthStore, createOAuthServer } from '@softistx/janus-oauth';

const oauth = createOAuthServer({
	auth, // your janus() instance
	store: createMemoryOAuthStore(), // tests only: use @softistx/janus-oauth-mongo in production
	issuer: 'https://id.example.com', // yours: the public origin users reach
	resources: { 'https://api.example.com/mcp': { scopes: ['read', 'write'] } }, // yours: canonical URL, no trailing slash
});

// 1. /authorize: validate, keep pending, show your consent screen.
const pending = await oauth.authorize(url.searchParams); // OAuthError when refused
// 2. The signed-in user decides on your screen.
const { redirectTo } = await oauth.approve(current, pending.requestId, { scopes: ['read'] });
//    ...or: await oauth.deny(pending.requestId)
// 3. /token: the client trades the code (PKCE verifier, resource) for a token.
const token = await oauth.exchange(new URLSearchParams(await request.text())); // by grant_type
//    The same call rotates the refresh token it carries (grant_type=refresh_token).
// 4. Your API: who does this bearer token belong to?
const who = await oauth.authenticate(request, { resource: 'https://api.example.com/mcp' });
// { userId, clientId, grantId, scopes } or null
```

OAuth 2.1 authorization code with PKCE `S256` only, a `resource` (RFC 8707) on
every request, `redirect_uri` matched exactly (loopback IP literals: any port), opaque access tokens bound to one
resource and stored as `sha256`, rotating refresh tokens whose reuse revokes the
grant. Lifetimes: code 60 s, pending request 10 min, access token 1 h, refresh
token 30 d sliding and 90 d at most (`lifetimes`). The consent screen is yours: the package is
headless. The [authorization guide](docs/guide/authorization.md) has the
detail. Clients are the store's (`store.upsertClient`), or arrive through the
registration paths below.

### Client registration

```ts
const oauth = createOAuthServer({
	// ...as above
	registration: {
		metadataDocuments: true, // client_id = the https URL of a JSON document
		dynamic: { redirectUris: ['https://chat.example.com/oauth/callback'] }, // or 'open' | 'off'
	},
});

// POST /register
return Response.json(await oauth.registerClient(await request.json()), { status: 201 });
```

Two paths, both off until named: **Client ID Metadata Documents**, fetched at
`authorize` over `https:` only, with no redirect, 5 KB, 3 s, public addresses
only, an optional host allow-list, the HTTP cache headers honoured and an
injectable `fetch`; and **Dynamic Client Registration** (RFC 7591) for public
clients, `'off'`, `'open'` or restricted to the redirect URIs you list. A
redirect URI is `https:` or loopback `http:`, never a fragment or a wildcard.
See [client registration](docs/guide/registration.md).

### Refresh, revocation and grants

```ts
// POST /token with grant_type=refresh_token: a new pair, the old refresh token spent.
const next = await oauth.exchange(new URLSearchParams(await request.text()));
// A spent refresh token shown again revokes the whole grant (OAuthError invalid_grant),
// unless it comes within lifetimes.refreshReuseGrace of its rotation (off by default).

// POST /revoke (RFC 7009): idempotent; a refresh token revokes its sign-in's tokens.
await oauth.revoke(new URLSearchParams(await request.text()));

// The user's "connected applications".
const grants = await oauth.grants.list(user); // { id, clientName, resource, scopes, ... }[]
await oauth.grants.revoke(user, grants[0].id); // only the user's own: true / false
await oauth.grants.revokeAll(user); // how many

// Hardening: a step after approve() failed, so take back what that approval gave.
const { redirectTo, receipt } = await oauth.approve(user, requestId); // the receipt stays on the server
await oauth.grants.undoApproval(user, receipt); // 'restored' | 'revoked' | 'changed' | 'gone'

// A sign-in session ended: close what it holds. Grants and other sessions stay.
await oauth.revokeSession(sid); // { codes, deviceAuthorizations, accessTokens, refreshTokens }

// Grants bound to one object (a workspace, say): list them, or revoke them when the user leaves it.
await oauth.grants.list(user, { bound: { type: 'workspace', id: 'w-1' } });
await oauth.grants.revokeAllBound(user, { type: 'workspace', id: 'w-1' }); // how many
await oauth.grants.listBound({ type: 'workspace', id: 'w-1' }); // the object owner's view: { items, nextCursor }

// An admin console (a store with the optional listClients / countClients / listClientGrants / revokeClientGrants; listClients answers each record as stored, secretHash included, so do not serialise it as is): every client, one client's grants (any user), revoke by client.
const clients = await oauth.grants.listClients({ limit: 50 }); // { items, nextCursor }
await oauth.grants.countClients({ source: 'registered' }); // how many, for a quota or a total; every client without a source
await oauth.grants.listForClient(clientId); // { items, nextCursor }
await oauth.grants.revokeForClient(clientId); // how many grants
await oauth.deleteClient(clientId); // removes the client, then closes its grants and tokens; true when a record was deleted
// import { deleteClient } from '@softistx/janus-oauth'
await deleteClient(store, clientId, { now: new Date() }); // the same delete from code that holds only a store (an admin service, a migration): no server to build

// The resource URL moved: close everything minted for the old one, for every user and client.
const counts = await store.revokeGrantsByResource(
  { equals: 'https://old.example.com/mcp' },
  new Date(),
  { dryRun: true }, // count first, write nothing
); // { grants, accessTokens, refreshTokens }
```

See [Refresh, revocation and grants](docs/guide/refresh-and-grants.md).

### Bound grants

A grant can be bound to the one object it acts in, such as the workspace the
user picked on the consent screen. The server stores it and answers it; it
never enforces it.

```ts
await oauth.approve(consent.signedIn, requestId, {
	scopes: ['read'],
	bound: { type: 'workspace', id: 'w-1' }, // type 1-64 characters, id 1-200
});

const who = await oauth.authenticate(request, { resource: mcp.resourceUrl });
who?.bound; // { type: 'workspace', id: 'w-1' } | null: pin the request to it
who?.clientName; // string | null
```

It needs a store with the optional `listBoundGrants` (the memory and MongoDB
stores have it); `approve` throws a `TypeError` for a bad shape or a store
without it. Approving again with another object, or none, revokes the tokens
the grant opened and opens a new grant. See
[Refresh, revocation and grants](docs/guide/refresh-and-grants.md#bound-grants).

### Client authentication and OpenID Connect hooks

A confidential client (a back end) authenticates with `client_secret_basic`;
its secret is shown once and stored as a hash. The endpoints read the Basic
header; **`/introspect` answers only an authenticated confidential client**.

```ts
const { client, clientSecret } = await oauth.createClient({
	name: 'Back office',
	redirectUris: ['https://office.example.com/callback'],
	tokenEndpointAuthMethod: 'client_secret_basic',
}); // clientSecret: shown here once, null for a public client

const gatewayClientId = client.id; // the one confidential client that may introspect

createOAuthEndpoints(oauth, {
	consentUrl: '/consent',
	// `authorize` runs for any authenticated confidential client: name yours.
	introspection: {
		authorize: (_request, client) =>
			client.id === gatewayClientId && { resources: [mcpUrl] },
	},
});
```

Carry `nonce`, `authTime`, `amr`, `acr` and `sid` (the janus session id, by default) through the flow, and add fields to
the token answer (what [`@softistx/janus-oidc`](https://github.com/softistx/janus/blob/develop/packages/janus-oidc/README.md) uses for `id_token`; [getting started](https://github.com/softistx/janus/blob/develop/packages/janus-oidc/docs/guide/getting-started.md)):

```ts
const oauth = createOAuthServer({
	auth, store, issuer, resources,
	defaultResource: 'https://api.example.com/mcp', // a request with no `resource` is for this one
	tokenResponse: ({ tokens, client, user, nonce, authTime, amr, acr }) => ({ id_token: sign(/* … */) }),
});
await oauth.approve(current, pending.requestId, { amr: ['pwd', 'otp'], acr: 'mfa' });
```

Guides: [Client authentication](docs/guide/client-authentication.md),
[OpenID Connect hooks](docs/guide/openid-hooks.md).

### Endpoints and MCP

```ts
import { createOAuthEndpoints, protectedResource } from '@softistx/janus-oauth';

// Authorization server: metadata, authorize, token, revoke (and register).
const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' });
for (const { method, path, handler } of endpoints.routes)
	app.on(method, path, (c) => handler(c.req.raw)); // Hono; any router that hands you a Request

// Resource server (an MCP server): RFC 9728 metadata and the 401 that starts the flow.
const mcp = protectedResource({ resource: 'https://api.example.com/mcp', issuer: 'https://id.example.com', scopes: ['read', 'write'] });
app.get('/.well-known/oauth-protected-resource/mcp', (c) => mcp.metadata(c.req.raw));
// no valid token: return mcp.challenge();  too few scopes: return mcp.insufficientScope(['write']);
```

An API that takes both API keys and OAuth access tokens resolves the caller
with `bearerCaller`, and `mcpClientDefaults` gives the authorization server the
redirect URIs and metadata-document hosts of the common MCP clients:

```ts
import { bearerCaller, createOAuthServer, mcpClientDefaults } from '@softistx/janus-oauth';

const oauth = createOAuthServer({ ...mcpClientDefaults, auth, store, issuer, resources: { [mcp.resourceUrl]: { scopes: mcp.scopes } } });
const callerOf = bearerCaller({ accounts: auth, oauth, resource: mcp }); // auth = janus({ apiKeys })

app.all('/mcp', async (c) => {
	const caller = await callerOf(c.req.raw);
	if (caller instanceof Response) return caller; // 401 with the challenge, or 503 on a store outage
	// caller = { kind: 'api-key' | 'oauth', id, name, userId, scopes, bound }
	return handleMcp(c, caller);
});
```

Every handler is `(Request) => Promise<Response>`, with RFC 6749 error bodies,
`Cache-Control: no-store` and `WWW-Authenticate` where due. `authorize` is also
where a client's metadata document is fetched, and `register` is open to
anyone when dynamic registration is on: rate-limit both. See
[Endpoints and MCP](docs/guide/endpoints.md).

### GraphQL

`@softistx/janus-oauth/graphql` is the consent screen's and the "connected
applications" screen's API, ready-made on
[`@softistx/janus-graphql`](https://github.com/softistx/janus/tree/develop/packages/janus-graphql):
include its type definitions and resolvers instead of writing your own.

```ts
import { janusTypeDefs, useJanus } from '@softistx/janus-graphql';
import { oauthResolvers, oauthTypeDefs } from '@softistx/janus-oauth/graphql';
import { createSchema, createYoga } from 'graphql-yoga';

const yoga = createYoga({
	schema: createSchema({
		typeDefs: [janusTypeDefs, oauthTypeDefs, typeDefs], // typeDefs defines Query and Mutation
		resolvers: [
			oauthResolvers({
				oauth, // createOAuthServer()'s result
				scopeLabels: { read: 'Read your data', write: 'Change your data' },
				freshWithin: '5m', // approving needs a session that proved who it is this recently
			}),
			resolvers,
		],
	}),
	plugins: [useJanus({ auth })],
});
```

```graphql
query { oauthRequest(id: "…") { client { id name host } redirectHost scopes { name label } authorizationDetails expiresAt } }
mutation ($details: String) { approveOAuthRequest(id: "…", scopes: ["read"], authorizationDetails: $details) { redirectTo } }
query { connectedApps { id client { name } scopes { label } authorizationDetails createdAt } }
```

`authorizationDetails` is the request's RFC 9396 details as a JSON array string, or `null` when none were asked: render every one. `approveOAuthRequest` takes `authorizationDetails: String`, the JSON array of the elements the viewer allows (a subset; omit it to allow all). `connectedApps` returns what was granted in the same shape.

`approveOAuthRequest` and `denyOAuthRequest` answer where to send the user
agent; the screen must show `client.id` (and `host`) and `redirectHost`, as
a client's name is whatever it claims. An older session is `STEP_UP_REQUIRED`:
your step-up mutations answer it (with the authenticator app's code when the
account has a second factor). Pass `admin` and add `oauthAdminTypeDefs` to
list and revoke another account's grants. Pass `bound: { allowed(viewer, bound, ctx) }`
to let `approveOAuthRequest(bound: { type, id })` bind the grant to an object
(`connectedApps(bound:)` lists those bound to one). `@softistx/janus-graphql` and `graphql`
are optional peers, needed only for this subpath. See
[GraphQL](docs/guide/graphql.md).

### Device authorization (RFC 8628)

For a client with no browser (a CLI, a TV): it asks for a pair of codes, shows the short one, and polls `/token` while the user approves on another device. Opt in on the server, and per client:

```ts
import {
	createOAuthEndpoints,
	createOAuthServer,
	DEVICE_GRANT,
} from '@softistx/janus-oauth';

const oauth = createOAuthServer({
	auth,
	store, // needs the device capability: the memory store and @softistx/janus-oauth-mongo have it
	issuer: 'https://id.example.com',
	resources: { 'https://api.example.com/mcp': { scopes: ['read', 'write'] } },
	deviceAuthorization: { verificationUri: 'https://id.example.com/device' }, // the page you build; add dynamicClients: true to let /register offer the grant
	// lifetimes: { deviceCode: '10m', devicePollInterval: '5s' } are the defaults
});

// The client lists the URN (DEVICE_GRANT) in grantTypes, else `unauthorized_client`.
// A list is taken as written: add 'refresh_token' for a client that refreshes.
await oauth.createClient({
	name: 'Acme CLI',
	redirectUris: ['http://127.0.0.1/callback'],
	grantTypes: [DEVICE_GRANT, 'refresh_token'],
});

const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' }); // adds POST /device_authorization
```

Your verification page, over GraphQL (`oauthTypeDefs` carries all three fields):

```graphql
query { oauthDeviceRequest(userCode: "bcdf-ghjk") { client { id name host } scopes { name label } authorizationDetails expiresAt } }
mutation { approveOAuthDeviceRequest(userCode: "bcdf-ghjk", scopes: ["read"], authorizationDetails: "[{\"type\":\"payment\"}]") }
mutation { denyOAuthDeviceRequest(userCode: "bcdf-ghjk") }
```

Install `beforeUserCodeLookup` in `oauthResolvers()` to throttle the guesses ([Traps](#traps)), and `beforeApprove` to refuse an approval from the request's details (throw `new OAuthError('invalid_authorization_details', ...)`: `BAD_USER_INPUT`, the request stays pending; [guide](docs/guide/graphql.md#refusing-an-approval)). `approveOptions` returns `{ amr, acr, authTime, sid }` for each approval, `authTime: null` when the time is unknown ([guide](docs/guide/graphql.md#recording-how-the-viewer-authenticated)). The flow, the user code, the security rules and the polling answers are in the [device guide](docs/guide/device.md).

### Pushed authorization requests (RFC 9126)

The client posts its authorization request to `/par` over a back channel it authenticated on, then sends the user to `/authorize` with only the `request_uri` it got back. The parameters never cross the browser, a bad request is refused before the user moves, and you can make it mandatory. Opt in on the server; a client can require it for itself:

```ts
import { createOAuthEndpoints, createOAuthServer } from '@softistx/janus-oauth';

const oauth = createOAuthServer({
	auth,
	store,
	issuer: 'https://id.example.com',
	resources: { 'https://api.example.com/mcp': { scopes: ['read'] } },
	pushedAuthorizationRequests: {}, // { required: true } refuses /authorize without a request_uri; { required: (client) => … } exempts clients
	// lifetimes: { pushedRequest: '60s' } is the default, never longer than `request`
});
await oauth.createClient({
	name: 'Back office',
	redirectUris: ['https://office.example.com/callback'],
	tokenEndpointAuthMethod: 'client_secret_basic',
	requirePushedAuthorizationRequests: true, // this client must push
});

const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' }); // adds POST /par
// Client: POST /par (Basic header, or client_id in the body for a public client)
//   -> 201 { "request_uri": "urn:ietf:params:oauth:request_uri:…", "expires_in": 60 }
// then:  GET /authorize?client_id=…&request_uri=…   (used once)
```

The pushed request is kept in the same store as pending requests, so no store method is added. The flow, the curl walkthrough, the errors and the one-use rule are in the [guide](docs/guide/par.md).

### DPoP: sender-constrained tokens (RFC 9449)

The client proves, on every request, that it holds the private key its token is bound to, so a stolen access token (or a public client's refresh token) is useless without it. Off until you set `dpop`; a proof is single-use through a replay cache, a server nonce, or both:

```ts
import {
	createMemoryDPoPReplayCache,
	createMemoryOAuthStore,
	createOAuthServer,
	protectedResource,
} from '@softistx/janus-oauth';

const oauth = createOAuthServer({
	auth,
	store: createMemoryOAuthStore(),
	issuer: 'https://id.example.com',
	resources: { 'https://api.example.com/mcp': { scopes: ['read'] } },
	dpop: {
		replay: createMemoryDPoPReplayCache(), // a single instance; Mongo: createMongoDPoPReplayCache(db)
		// algorithms: ['ES256', 'EdDSA'] is the default; proofLifetime: '60s'
		// required: true refuses every token request without a proof; a function of the client exempts some
		// nonce: { secret } adds stateless server nonces (use_dpop_nonce)
	},
});
// A client's `DPoP` header at /token (and /par) now gets token_type "DPoP"; a client can require it
// with createClient({ dpopBoundAccessTokens: true }) or `dpop_bound_access_tokens` at registration.

// Your API: `Authorization: DPoP <token>` plus the request's proof.
const mcp = protectedResource({
	resource: 'https://api.example.com/mcp',
	issuer: 'https://id.example.com',
	dpop: { algorithms: ['ES256', 'EdDSA'] }, // advisory: keep equal to the server's
});
const result = await oauth.authenticateRequest(request, { resource: mcp.resourceUrl });
if ('refused' in result) {
	// result.refused = { scheme, error, nonce? }: answer mcp.challenge({ scheme, error }), and DPoP-Nonce
} else {
	// result.ok.jkt: the key, `null` for a plain bearer token
}
```

A bound token sent as `Bearer` is refused. `dpop_jkt` binds the code at `/authorize` and `/par`; a public client's refresh token is bound too, a confidential client's is not. `bearerCaller`, introspection (`token_type: 'DPoP'`, `cnf`) and `@softistx/janus-oidc`'s userinfo take it as well. The guide has the options, the nonce retry, the refusals and the proxy rule: [DPoP](docs/guide/dpop.md).

### Token exchange: delegated access tokens (RFC 8693)

A confidential service trades a user's access token for a narrower one of its own. Off until you set `tokenExchange` and the client lists the grant; your `policy` decides each exchange, and `null` refuses it:

```ts
import {
	createMemoryOAuthStore,
	createOAuthServer,
	TOKEN_EXCHANGE_GRANT,
} from '@softistx/janus-oauth';

const oauth = createOAuthServer({
	auth,
	store: createMemoryOAuthStore(),
	issuer: 'https://id.example.com',
	resources: { 'https://api.example.com/mcp': { scopes: ['read', 'write'] } },
	tokenExchange: {
		policy: ({ clientId, subject, scopes, resource }) =>
			clientId === 'reports-service' &&
			subject.clientId === 'web-app' && // only tokens the web app issued
			resource === 'https://reports.example.com/api' && // the exchange may re-target another resource
			subject.scopes.includes('read')
				? { mode: 'delegation', scopes: scopes.filter((s) => s === 'read') }
				: null, // access_denied
	},
});

// Never implied, never for a public client, never through /register: you create the client.
const { client, clientSecret } = await oauth.createClient({
	name: 'Reports service',
	redirectUris: [],
	tokenEndpointAuthMethod: 'client_secret_basic',
	grantTypes: [TOKEN_EXCHANGE_GRANT],
});

// POST /token with Basic client credentials, then:
const answer = await oauth.exchange(
	{
		grant_type: TOKEN_EXCHANGE_GRANT,
		subject_token: usersAccessToken,
		subject_token_type: 'urn:ietf:params:oauth:token-type:access_token',
		scope: 'read',
	},
	{ clientId: client.id, clientSecret: clientSecret ?? '' },
);
// answer.access_token, answer.issued_token_type; never a refresh_token
```

The new token is for the same user, holds at most the subject token's live scopes, never outlives it, and lives under its grant, so revoking the grant (or the client) closes it. `delegation` adds `act` (the JWT claim, the introspection field, `principal.actor`, `caller.actor`); `impersonation` does not. No chains, one DPoP proof key for both tokens, no `id_token` from `@softistx/janus-oidc`. The guide has the request, the policy, the ceilings and every refusal: [Token exchange](docs/guide/token-exchange.md).

### Client credentials: a token for a service (RFC 6749 section 4.4)

A confidential back end asks the token endpoint for an access token of its own, with no user. Opt in at three levels: `clientCredentials: true` on the server, `clientCredentials: true` on each resource that accepts such tokens, and `grantTypes` with `allowedScopes` and `defaultScopes` on the client. The API then opts in once more (`bearerCaller({ …, clientCredentials: true })` or `oauth.authenticate(request, { resource, clientCredentials: true })`), else it refuses these tokens:

```ts
import {
	CLIENT_CREDENTIALS_GRANT,
	createMemoryOAuthStore,
	createOAuthServer,
} from '@softistx/janus-oauth';

const oauth = createOAuthServer({
	auth,
	store: createMemoryOAuthStore(),
	issuer: 'https://id.example.com',
	resources: {
		'https://api.example.com/mcp': { scopes: ['read', 'write'], clientCredentials: true },
	},
	defaultResource: 'https://api.example.com/mcp', // must opt in to be this grant's default
	clientCredentials: true,
});

// Never implied, never for a public client, never through /register: you create the client.
const { client, clientSecret } = await oauth.createClient({
	name: 'Nightly sync',
	redirectUris: [],
	tokenEndpointAuthMethod: 'client_secret_basic',
	grantTypes: [CLIENT_CREDENTIALS_GRANT],
	allowedScopes: ['read', 'write'],
	defaultScopes: ['read'],
});

// POST /token with Basic client credentials, then:
const answer = await oauth.exchange(
	{ grant_type: CLIENT_CREDENTIALS_GRANT, scope: 'read' },
	{ clientId: client.id, clientSecret: clientSecret ?? '' },
);
// answer.access_token; never a refresh_token or an id_token

// The API: a client-only token is a 401 `invalid_token` unless it opts in.
const callerOf = bearerCaller({ accounts: auth, oauth, resource: mcp, clientCredentials: true });
// caller.kind === 'client': caller.userId is null, caller.clientId is the client
```

The token's `sub` is the client id, `resource` (RFC 8707) or `defaultResource` is its audience, and its scopes are the asked ones (the client's `defaultScopes` when none) cut to `allowedScopes` and to what the resource offers. A DPoP proof or a `dpopBoundAccessTokens` client binds it. It lives under a grant of its own per client and resource (`userId` is the client id), so deleting the client or dropping the grant type closes it (an issued token also goes inactive at introspection and `authenticate`, since the client must still list the grant and allow its scopes). **Revoking the grant does not cut the client off**: its next request reopens it; delete the client, drop `client_credentials` from its `grantTypes` or rotate its secret. `authenticate` refuses a client-only token unless called with `{ clientCredentials: true }`, then answers `subjectType: 'client'` (an `OAuthClientPrincipal`, no `userId`), the hooks see it, the new `oauth.token.issued` event has no `userId`, and a token exchange refuses such a token as its subject. Only `client_secret_basic` clients are supported. The guide has the request, the scope rules and every refusal: [Client credentials](docs/guide/client-credentials.md).

### Authorization details (RFC 9396)

A resource declares the rich authorization requests it accepts (a payment of this amount to this account, rather than a scope); a client opts in per type. A client sends `authorization_details` at `/authorize`, `/par` or the device endpoint, the consent view shows it and `approve` or `approveDevice` allows a subset. The token endpoint (code and refresh grants) narrows and issues it, JWT access tokens and introspection carry it, and `principal.authorizationDetails` exposes it. Token exchange inherits the subject's details on the same resource, lets the policy narrow them and drops them on another resource. Every flow can only narrow, never widen.

```ts
import { createMemoryOAuthStore, createOAuthServer } from '@softistx/janus-oauth';
import { z } from 'zod';

const oauth = createOAuthServer({
	auth,
	store: createMemoryOAuthStore(),
	issuer: 'https://id.example.com',
	resources: {
		'https://api.example.com/pay': {
			scopes: ['read'],
			authorizationDetails: {
				payment: {
					schema: z.strictObject({
						type: z.literal('payment'),
						amount: z.number().positive(),
						currency: z.string().length(3),
					}),
				},
			},
		},
	},
});

oauth.authorizationDetailsTypes; // ['payment'], also `authorization_details_types_supported` in the metadata
await oauth.createClient({
	name: 'Bank app',
	redirectUris: ['https://app.example.com/callback'],
	authorizationDetailsTypes: ['payment'], // never implied: absent means none
});
```

```ts
// /authorize or /par: authorization_details=[{"type":"payment","amount":12.5,"currency":"EUR"}], no scope needed
const view = await oauth.authorize(params);
view.authorizationDetails; // validated, [] when none: render every one on the consent screen

// allow all of them (the default), or a subset, element by element
await oauth.approve(user, view.requestId, {
	authorizationDetails: view.authorizationDetails.slice(0, 1),
});
```

[Guide](docs/guide/authorization-details.md): the limits (4 KiB at `/authorize`, 8 KiB at `/par`, 16 details, depth 8, `type` of 1 to 64 characters, `locations` equal to `[resource]`, safe numbers only) and every refusal.

### Events

`createOAuthServer({ events })` takes a listener (sync or async) or a list, called with `{ id, type, occurredAt, issuer, clientId?, userId?, data }` after each write. A listener that throws fails nothing; it is an `OAUTH_EVENT_FAILED` warning. Events hold ids and codes, never a token, a secret or an IP address.

```ts
const oauth = createOAuthServer({
  // …auth, store, issuer, resources
  events: (event) => {
    if (event.type === 'oauth.refresh.reused') alert(event.userId, event.clientId);
  },
});
```

Types: `oauth.grant.created`, `oauth.grant.revoked`, `oauth.request.denied`, `oauth.refresh.reused`, `oauth.client.loginFailed`, `oauth.device.decided`, `oauth.token.exchanged`, `oauth.client.registered`, `oauth.grant.restored`. [Guide](docs/guide/events.md)

### The store

`OAuthStore` holds six kinds of record:

| Record | Holds | Atomic operation |
| --- | --- | --- |
| client | a `client_id`, its name and its redirect URIs | |
| authorization request | a request waiting for the user's decision | `consumeAuthorizationRequest`: handed over once |
| code | an authorization code, by hash | `consumeOAuthCode`: `consumed` once, then `replayed` |
| grant | what one user allowed one client on one resource, with which scopes | `upsertGrant`: one grant per user, client and resource |
| access token | an access token, by hash | |
| refresh token | a refresh token, by hash | `rotateRefreshToken`: `rotated` once, then `reused` |

Rules every store keeps: an absence is `null`, `false`, `0` or `[]` and a
failure throws `StoreFailure`; each method is atomic; **codes and tokens are
stored as `sha256` hex hashes, never as the secret**; expiry and revocation are
the caller's decision, so a read answers a record as it is; time is passed in.
The [store guide](docs/guide/store.md) has the detail.

### Signing keys

`SigningKeyStore` holds the keys that will sign JWT access tokens: one
`current` key signs, a `next` key is published ahead so that clients have
cached it before it signs, and a `retired` key stays in the JWKS until the
longest token it signed has expired. `rotateSigningKeys()` is the step your
scheduled job calls; `publicJwks()` is what your `jwks_uri` serves.

```ts
import {
	createMemorySigningKeys, // a database adapter's factory in production
	publicJwks,
	rotateSigningKeys,
} from '@softistx/janus-oauth';

const keys = createMemorySigningKeys();

// Hourly, from a scheduler; safe to run twice and from several instances.
await rotateSigningKeys(keys, {
	now: new Date(),
	lead: '1h', // a next key is published this long before it signs
	retireAfter: '2h', // a retired key stays published this long
	every: '90d', // a key signs this long (default '90d')
	// alg: 'EdDSA', // ES256 is the default
});

// The body of GET /jwks.json
const jwks = await publicJwks(keys, new Date());
```

The store holds the private JWK (`d`); encrypting it at rest is the adapter's
job. Run `describeSigningKeyStores()` from `@softistx/janus-oauth/conformance`
against an adapter, like `describeOAuthStores()`. [Signing keys guide](docs/guide/keys.md).

### JWT access tokens

Opaque tokens stay the default. Give `accessTokens` the key store and the
access tokens become RFC 9068 JWTs (`typ: at+jwt`, signed with the `current`
key, `kid` and `alg` in the header; claims `iss`, `sub`, `aud` = the resource,
`client_id`, `scope`, `jti`, `exp`, `iat`). The refresh token stays opaque, and
the store still holds the hash of the JWT, so the `OAuthStore` port is the same.
`accessTokens.claims` adds your own claims (a `roles` array, say); the reserved
ones are refused, and introspection does not return them
([guide](docs/guide/jwt.md#custom-claims)). `accessTokens.scopes` narrows an
access token's scopes per subject, never widens them, for opaque tokens too
([guide](docs/guide/jwt.md#narrowing-the-scopes-per-token)).

```ts
// Opaque or JWT: drop the scopes a subject lost since consent.
const oauth = createOAuthServer({
	auth, store, issuer, resources,
	accessTokens: {
		scopes: async ({ subject, scopes }) => {
			const allowed = await scopesOf(subject); // your own lookup
			return scopes.filter((scope) => allowed.includes(scope));
		},
	},
});
```

```ts
import {
	createMemorySigningKeys,
	createOAuthEndpoints,
	createOAuthServer,
	rotateSigningKeys,
} from '@softistx/janus-oauth';

const keys = createMemorySigningKeys(); // a database adapter's factory in production
await rotateSigningKeys(keys, { now: new Date(), lead: '1h', retireAfter: '2h' }); // first current key

const oauth = createOAuthServer({
	auth, store, issuer, resources,
	accessTokens: { format: 'jwt', keys }, // `format: 'jwt'` without `keys` does not compile
});

const endpoints = createOAuthEndpoints(oauth, {
	consentUrl: '/consent',
	// Opt-in RFC 7662 introspection: the caller authenticates as a confidential client
	// (`Authorization: Basic`), then `authorize(request, client)` is yours.
	// `true` admits every resource (a trusted gateway); `{ resources }` only tokens of those.
	// Name the client: a bare `true`/object admits every confidential client.
	// gatewayClientId: the id of the one confidential client that may introspect
	introspection: { authorize: (_request, client) => client.id === gatewayClientId && { resources: ['https://api.example.com/mcp'] } },
});
// endpoints.jwks: GET /jwks.json, endpoints.introspect: POST /introspect;
// the metadata announces jwks_uri and introspection_endpoint.

// In the API: signature, key still published, then the store (revocation).
const principal = await oauth.authenticate(request, { resource: 'https://api.example.com/mcp' });
```

A resource server may verify the signature offline against `jwks_uri`, but then
it misses a revocation until the token expires: call `oauth.authenticate()` or
introspect when revocation matters. [JWT access tokens guide](docs/guide/jwt.md).

### Testing a store

```ts
import { describe, it } from 'bun:test';
import { describeOAuthStores } from '@softistx/janus-oauth/conformance';

describeOAuthStores({
	name: 'my store',
	harness: {
		async open() {
			return { store: await openMyStore(), close: () => closeMyStore() };
		},
	},
	runner: { describe, it },
});
```

The harness opens a fresh, empty store per case. Give it `faults` too, so the
outage cases prove that a failure rejects rather than answering "absent"; with
none, they are reported as skipped. A case's `needs` is one `OAuthStoreNeed` or a list of them: a custom runner normalises it with `[needs ?? []].flat()`, never `needs === 'faults'`. Without a test framework, loop over `allOAuthStoreCases` calling `runOAuthStoreCase(case, harness)`; `oauthStoreCases` and `oauthStoreOutageCases` are the two halves, and `SKIP_REASONS` the skip texts. `referenceOAuthStoreHarness()` is the
example to copy.

## API

| Export | What it is |
| --- | --- |
| `createOAuthServer(options)` | The flow: `authorize`, `approve` / `deny` (`deny(requestId, { error, description })` answers `unmet_authentication_requirements` and the other authorization errors of `DenyError`; default `access_denied`), `exchange` (by `grant_type`), `revoke`, `grants`, `authenticate`, `registerClient`. Options: `auth`, `store`, `issuer`, `resources`, `lifetimes`, `clock`, `freshWithin`, `registration`, `accessTokens`, `defaultResource`, `tokenResponse`, `deviceAuthorization`, `pushedAuthorizationRequests`, `dpop`, `tokenExchange`, `clientCredentials`, `events`. Also `authenticateRequest(request, { resource })` (the principal, or the refusal to challenge with), `createClient(client)` (a confidential client's secret is answered once), `deleteClient(clientId)` (also exported standalone as `deleteClient(store, clientId, { now })`; deletes the client, then revokes its grants and every token it holds, exchanged ones included; `true` when a record was deleted; a `TypeError` on a store without `revokeClientGrants`, client left intact), `authenticateClient(params, credentials)`, `introspect(params)` (RFC 7662) and `jwks()` (JWT format only). `exchange`, `exchangeCode`, `exchangeRefreshToken` and `revoke` take the Basic `credentials` as a second argument. A wiring mistake is a `TypeError` when it is called |
| `backchannelLogoutUri`, `backchannelLogoutSessionRequired` | A client registers a Back-Channel Logout 1.0 endpoint: on the record, `createClient` and dynamic registration (`backchannel_logout_uri`, `backchannel_logout_session_required`); `https:` only, no fragment; a metadata document ignores them. `OAuthClientInfo` gains both as optional fields. The conformance case `clients.backchannelLogoutRoundTrip` must pass in any store. [Guide](docs/guide/registration.md#back-channel-logout-uri) |
| `oauth.client(clientId)`, `postLogoutRedirectUris` | A client's public facts as `OAuthClientInfo` (`null` when unknown; a metadata document client is refetched when stale), for an end-session endpoint. A client registers `postLogoutRedirectUris` (RP-Initiated Logout 1.0): the record, `createClient`, dynamic registration's `post_logout_redirect_uris` and a metadata document; at most 10, redirect URI rules, matched exactly. `OAuthClientInfo` gains an optional `postLogoutRedirectUris` (absent is `[]`), so a hand-built one still compiles; `OAuthServer` gains a required `client()` (**a hand-built server double must add it**). The conformance case `clients.postLogoutRedirectUrisRoundTrip` must pass in any store. [Guide](docs/guide/registration.md#post-logout-redirect-uris) |
| `oauth.authorizeDevice(params, credentials?)`, `deviceRequest(userCode)`, `approveDevice(who, userCode, options?)`, `denyDevice(userCode)`, `exchangeDeviceCode(params, credentials?)`, `oauth.deviceAuthorization` | The device grant (RFC 8628), on the server `createOAuthServer({ deviceAuthorization: { verificationUri } })` answers; each throws an `OAuthError` (`unsupported_grant_type`) when the option is unset. Types `OAuthDeviceAuthorization` (the endpoint's answer: `device_code`, `user_code`, `verification_uri`, `verification_uri_complete`, `expires_in`, `interval`), `OAuthDeviceRequestView` (with `authorizationDetails`, required: **a breaking type change for a hand-built view**) and `OAuthDeviceOptions` (the `deviceAuthorization` option). Options `deviceAuthorization: { verificationUri, dynamicClients? }` (`dynamicClients` default `false`: whether `/register` may offer the grant), `lifetimes.deviceCode` (`'10m'`), `lifetimes.devicePollInterval` (`'5s'`), both above zero, `endpoints.deviceAuthorization`. [Guide](docs/guide/device.md) |
| `oauth.pushAuthorizationRequest(params, credentials?)`, `oauth.pushedAuthorizationRequests`, `OAuthPushedAuthorization`, `OAuthPushedRequestOptions`, `OAuthClientRequirement` | Pushed authorization requests (RFC 9126), on the server `createOAuthServer({ pushedAuthorizationRequests: {} })` answers; the method throws an `OAuthError` (`invalid_request`) when the option is unset. `OAuthPushedAuthorization` is the endpoint's answer (`requestUri`, `expiresIn`); `OAuthPushedRequestOptions` is `{ required? }` (`required` defaults to `false`; `true` makes every client push; a function of the client, `(client: OAuthClientInfo) => boolean`, makes the ones it answers `true` for push and exempts the others). Options `lifetimes.pushedRequest` (`'60s'`, above zero, not longer than `lifetimes.request`), `endpoints.pushedAuthorizationRequest`; a client's `requirePushedAuthorizationRequests` (`createClient`, the record, registration's `require_pushed_authorization_requests`). `OAuthError` gains the code `invalid_request_uri`. [Guide](docs/guide/par.md) |
| `CLIENT_CREDENTIALS_GRANT`, `clientCredentials`, `oauth.clientCredentials`, `allowedScopes`, `defaultScopes`, `subjectType`, `OAuthUserPrincipal`, `OAuthUserAuthentication`, `OAuthClientAuthenticateOptions`, `BearerClientCallerOptions`, `BearerServiceClientCallerOptions` | The client credentials grant (RFC 6749 section 4.4). `CLIENT_CREDENTIALS_GRANT` is `'client_credentials'`; the server option `clientCredentials: true` serves it and lists it in `grant_types_supported` (a non-boolean is a `TypeError`), and `OAuthServer.clientCredentials` is a `boolean`. A client lists the grant in `grantTypes` and sets `allowedScopes` (the ceiling) and `defaultScopes` (within it) on `createClient` and the record (optional string arrays; a `TypeError` for a list without the grant, a public client, or a server without the option). `resources[url].clientCredentials` opts a resource in (`invalid_target` otherwise; `defaultResource` too; the server option needs one). `OAuthPrincipal` is now `OAuthUserPrincipal \| OAuthClientPrincipal`, told apart by `subjectType` (`'client'` has no `userId`), and `authenticate` / `authenticateRequest` answer the client branch only with `{ clientCredentials: true }`; `bearerCaller({ …, clientCredentials: true })` answers a `ClientCredentialsCaller` (`kind: 'client'`, `userId: null`, `clientId`). `subjectType?: 'client'` is on `AccessTokenClaimsContext` and `OAuthTokenResponseContext`. The new event `oauth.token.issued` has no `userId`. `OAuthError` gains no code. Dynamic registration and metadata documents refuse the grant (`invalid_client_metadata`). [Guide](docs/guide/client-credentials.md) |
| `OAuthEvent`, `OAuthEventType`, `OAuthEventListener`, `OAuthEvents` | The `events` option: a listener or a list, sync or async, called after each write with `{ id, type, occurredAt, issuer, clientId?, userId?, data }`; twelve types (`oauth.grant.created`, `oauth.grant.revoked`, `oauth.chain.revoked`, `oauth.grant.restored`, `oauth.session.revoked`, `oauth.request.denied`, `oauth.refresh.reused`, `oauth.client.loginFailed`, `oauth.device.decided`, `oauth.token.exchanged`, `oauth.token.issued` (the client credentials grant: no `userId`), `oauth.client.registered`). A failing listener is an `OAUTH_EVENT_FAILED` warning, never a failed request. [Guide](docs/guide/events.md) |
| `OAuthDPoPOptions`, `OAuthClientRequirement`, `DPoPReplayCache`, `createMemoryDPoPReplayCache()`, `createDPoPNonces()`, `DPoPNonces`, `replayKey()`, `verifyDPoPProof()`, `jwkThumbprint()`, `DPoPProof`, `DPoPProofCheck`, `DPoPAlgorithm`, `DPoPRequest`, `OAuthAuthentication`, `OAuthRefusal`, `OAuthAuthenticateInput`, `UseDPoPNonceError` | DPoP (RFC 9449), on the server `createOAuthServer({ dpop })` answers. `dpop: { algorithms?, proofLifetime?, required?, nonce?, replay? }` (`required` is a boolean or a function of the client that exempts some; a `TypeError` unless `replay` or `nonce` is given); the replay port `spend(key, expiresAt)` and its memory reference; `oauth.dpop` (`false` or `{ required, algorithms }`); a client's `dpopBoundAccessTokens` (`createClient`, the record, registration's `dpop_bound_access_tokens`); `principal.jkt`; the trailing `DPoPRequest` (`{ proof, method, url }`) of `exchange`, `exchangeCode`, `exchangeRefreshToken`, `exchangeDeviceCode` and `pushAuthorizationRequest`; `UseDPoPNonceError` is the `OAuthError` of `use_dpop_nonce` and carries the `nonce` for the header. `OAuthError` gains the codes `invalid_dpop_proof` and `use_dpop_nonce`. [Guide](docs/guide/dpop.md) |
| `TOKEN_EXCHANGE_GRANT`, `OAuthTokenExchangeOptions`, `OAuthTokenExchangeContext`, `OAuthTokenExchangePolicy`, `OAuthTokenActor` | The token exchange grant (RFC 8693), on the server `createOAuthServer({ tokenExchange: { policy } })` answers. `policy(context)` gets `{ clientId, subject: { userId, clientId, scopes, authorizationDetails, resource }, actor, scopes, resource, authorizationDetails }` and answers `{ mode: 'delegation' \| 'impersonation', scopes?, authorizationDetails? }` (details can only narrow; a widening is a `TypeError`) or `null` (`access_denied`); a missing function is a `TypeError`. `OAuthTokenResponse.issued_token_type?` is the access-token URN on this grant only; `OAuthPrincipal.actor?` and `BearerCaller.actor?` are an `OAuthTokenActor` (`{ sub, clientId? }`) for a delegated token, and the stored access token record has the same optional `actor`. Introspection answers `act`. `OAuthServer.tokenExchange` is a `boolean`: true when the grant is served. `OAuthError` gains no code. The new token inherits the subject's authorization details on its own resource and holds none on another; an `authorization_details` request parameter is `invalid_request`. [Guide](docs/guide/token-exchange.md) |
| `oauth.authorizationDetailsTypes`, `resources[url].authorizationDetails`, `OAuthAuthorizationDetail`, `OAuthAuthorizationDetailType`, `OAuthAuthorizationDetailTypes`, `OAuthJsonValue`, `canonicalAuthorizationDetails()` | Authorization details (RFC 9396), declaration and storage. A resource declares `authorizationDetails: { [type]: { schema } }` (a Standard Schema); `oauth.authorizationDetailsTypes` is every declared type, sorted, and the metadata's `authorization_details_types_supported` appears only when it is not empty. A client lists the types it may use as `authorizationDetailsTypes` (`createClient`, the record; never implied; each must be declared, else a `TypeError`). `resources[url].scopes` may be `[]` when a type is declared. Parsing and validation refuse with `OAuthError` code `invalid_authorization_details`, which `OAuthErrorCode` gains. The store port now carries `authorizationDetails` on requests, codes, grants, tokens and device authorizations and `authorizationDetailsTypes` on clients (absent when not given), the memory store keeps them, and seven new conformance cases must pass in any store; `canonicalAuthorizationDetails(details)` is the canonical JSON text for a store that keeps them as a string. `/authorize`, `/par` and consent read them (see the next row); the device flow too (see the guide's device section). [Guide](docs/guide/authorization-details.md), [store](docs/guide/store.md#authorization-details) |
| `AuthorizationView.acrValues`, `maxAge`, `prompt`, `loginHint` | The `acr_values`, `max_age`, `prompt` and `login_hint` of `/authorize` and `/par` are kept on the pending request and shown on the view (`[]`, `null`, `[]`, `null` when not sent); the GraphQL `OAuthRequest` has the same four fields. `max_age` is a non-negative integer (at most 2147483647), `prompt` a list of `none`, `login`, `consent`, `select_account` (`none` alone), and a bad value is `invalid_request`. **The package keeps and exposes them and enforces none**: your application decides what proof to demand before `approve`; `prompt=none` is not handled. A third-party store keeps four optional record members and passes the new conformance case `requests.authenticationHintsRoundTrip`; MongoDB deployments run `syncMongoOAuth`. [Guide](docs/guide/authorization.md#authentication-hints) |
| `AuthorizationView.authorizationDetails`, `ApproveOptions.authorizationDetails` | Authorization details at `/authorize`, `/par` and consent (RFC 9396). A request carries `authorization_details` (4 KiB at `/authorize`, 8 KiB at `/par`); it is validated against the resource's types and the client's `authorizationDetailsTypes`, stored on the request, and shown on the view as a required `authorizationDetails` (`[]` for none; **a breaking type change for a hand-built `AuthorizationView`**). A request needs at least one scope **or** one detail, so a resource may offer `scopes: []`. `approve(who, id, { authorizationDetails })` allows a subset, element by element and compared canonically (all by default); more than asked, or a changed detail, is `invalid_authorization_details`, and no scope and no detail is `invalid_scope`. The code and the grant hold the allowed details; a re-consent **replaces** the grant's, and leaving one out revokes the grant's tokens first. The store is read back once after a write that carries details, and a store that dropped them is a `TypeError`. The token endpoint (code and refresh grants) narrows and issues them (`authorization_details` in the answer, the JWT claim, introspection, `principal.authorizationDetails`, `caller.authorizationDetails`). [Guide](docs/guide/authorization-details.md#the-token-endpoint) |
| `OAuthDeviceAuthorizations`, `OAuthDeviceAuthorizationRecord`, `OAuthDeviceDecision`, `OAuthDevicePoll`, `OAuthDevicePollExpectation`, `OAUTH_DEVICE_SLOW_DOWN_MS` | The optional store capability of the device grant: four methods, all or none (`insertDeviceAuthorization`, `findDeviceAuthorization`, `decideDeviceAuthorization`, `pollDeviceAuthorization`), the poll's answers, and the 5 000 ms a `slow_down` adds to the interval ([store guide](docs/guide/store.md#device-authorizations-optional-capability)) |
| `OAuthError` | A refusal in RFC 6749 form: `code` (RFC 8628 adds `authorization_pending`, `slow_down`, `expired_token` and `unauthorized_client`), `status`, `redirectTo`, and `toJSON()` → `{ error, error_description }`. Its description names a shape, never a value the client sent |
| `NoSigningKeyError` | An `OAuthError` `temporarily_unavailable` (status 503): JWT access tokens are on and the key store holds no `current` key. The token endpoint answers 503; the code is not spent |
| `createOAuthEndpoints(oauth, options)` | The fetch-style handlers (`metadata`, `authorize`, `token`, `register`, `revoke`, `deviceAuthorization` with the device grant, `pushedAuthorizationRequest` with `pushedAuthorizationRequests`, and `jwks` with JWT access tokens, `introspect` with `introspection: { authorize }`) and their `routes` |
| `protectedResource(options)` | RFC 9728 metadata and the `WWW-Authenticate` challenges for the API that accepts the tokens; `.scopes` is the deduplicated list it was given (`[]` when none); `dpop: { algorithms, required? }` adds the `DPoP algs="…"` challenge and the DPoP fields of the metadata, and `.dpop` reads it back |
| `bearerCaller({ accounts, oauth, resource })` | `oauth` is `Pick<OAuthServer, 'authenticateRequest'>` and `resource` a `Pick` of `ProtectedResource` with `dpop`. `(request) => Promise<BearerCaller \| Response>`: an API key of `accounts` or an OAuth access token for `resource`, as `{ kind, id, name, userId, scopes, bound }`, else the 401 / 503 to answer. Types `BearerCaller`, `BearerCallerOptions`, `BearerAccounts` |
| `mcpClientDefaults`, `MCP_CLIENT_REDIRECT_URIS`, `MCP_METADATA_DOCUMENT_HOSTS` | Frozen `lifetimes` and `registration` for an MCP-facing server, to spread into `createOAuthServer`; loopback redirects match any port |
| `OAuthBound`, `OAuthGrantListOptions` | `{ type, id }`, the object a grant is bound to (`approve`'s `bound`, `principal.bound`, `grant.bound`), and `grants.list`'s `{ bound? }` filter |
| `oauth.grants.undoApproval(user, receipt)`, `OAuthApprovalReceipt`, `OAuthApprovalState`, `OAuthApprovalUndoOutcome`, `OAuthApprovalUndo`, `OAuthApprovalRef`, `OAuthApprovalWithdrawal`, `OAuthGrantState`, `OAuthGrantMatch` | `approve` and `approveDevice` also answer `receipt`, plain JSON that stays on the server. `undoApproval` takes back what that one approval gave, unless the grant was approved again since: `'restored'`, `'revoked'`, `'changed'` or `'gone'`. It never leaves more access than stood before. Needs the optional store capability `undo` (`withdrawApproval`, `restoreGrant`: both or neither); without it the call throws a `TypeError` and `approve` is unchanged. `OAuthServer` gains `grants.undoApproval`, and the answers of `approve` and `approveDevice` a required `receipt` (**a hand-built server double must add both**). [Guide](docs/guide/refresh-and-grants.md#undoing-an-approval) |
| `OAuthStore`, `createMemoryOAuthStore()`, `assertOAuthStore()` | The port a database implements, its in-memory reference, and the wiring-time check. `listClients`, `countClients`, `listClientGrants`, `revokeClientGrants` and `listBoundGrants` (bound grants) are optional; without them the admin calls of `oauth.grants` throw a `TypeError`. `listGrantsBySid` (the grants of a session's `sid`, for back-channel logout) is optional too and not an `oauth.grants` call: the caller checks that the store has it. `revokeSession` and `isSessionRevoked` (ending what one session obtained) are optional, both or neither. `oauthPageLimit()` and `oauthClientCountSource()` are the checks a store of your own shares with them (a page `limit`, a count's `source`) |
| `OAuthSessionGrant`, `OAuthSessionGrants` | `{ grantId, clientId }`, and the optional `listGrantsBySid(sid, now)` capability: the grants holding a standing token issued under a session. See [the store guide](docs/guide/store.md#grants-of-a-session-optional-capability) |
| `OAuthChainRevocation`, `OAuthTokenChain`, `OAuthChainRevocationCounts`, `OAuthChainField` | The optional `revokeTokenChain(chain, at)` capability: revoke the tokens of one chain of a grant, the `{ grantId, chainId? }` naming it, the counts it answers, and the `chainId` both token records carry. See [the store guide](docs/guide/store.md#revoking-one-chain-optional-capability) |
| `OAuthSessionRevocation`, `OAuthSessionRevocationCounts` | The optional `revokeSession(sid, { at, until })` and `isSessionRevoked(sid, now)` capability, and the counts a call answers. See [the store guide](docs/guide/store.md#ending-a-session-optional-capability) |
| `OAuthPage`, `OAuthPageOptions`, `oauthPageLimit()`, `OAuthClientCountOptions`, `oauthClientCountSource()`, `OAuthClientGrantView`, `OAuthClientGrantType`, `DEVICE_GRANT` | The `{ items, nextCursor }` page; `{ cursor?, limit? }` (limit default 50, at most 500, else `TypeError`) and the function that applies that rule; `{ source? }` (`'registered'` or `'metadata'`, else `TypeError`; every client without it), the options of `countClients`, and the function that applies that rule; an admin grant row (`userId`, `revokedAt` included); `'authorization_code' \| 'refresh_token' \| 'urn:ietf:params:oauth:grant-type:device_code' \| 'urn:ietf:params:oauth:grant-type:token-exchange' \| 'client_credentials'`, the `grantTypes` of a client, enforced (absent means the first two; an explicit list is taken as written; the device, token exchange and client credentials grants are never implied); `DEVICE_GRANT` is that URN as a constant |
| `SigningKeyStore`, `createMemorySigningKeys()`, `assertSigningKeyStore()` | The signing-key port (`findKeys(now)`, `findCurrentKey(now)`, `findPublicKeys(now)`, `insertKey`, atomic `promote`, `retire`), its in-memory reference and the wiring-time check |
| `rotateSigningKeys(store, { now, lead, retireAfter, every?, alg? })` | One rotation step: inserts the first `current` key, a `next` key `lead` ahead, and promotes it when due; answers `{ inserted, promoted }` |
| `publicJwks(store, now)` | `{ keys }`: current, next and not-yet-expired retired keys, public members only |
| `OAuthAccessTokens` (`scopes?` works with opaque tokens too), `OAuthIntrospectionOptions`, `OAuthIntrospectionCaller`, `OAuthIntrospection`, `OAuthIntrospectOptions` | The `accessTokens` option (`{ format: 'jwt', keys }`); the introspection endpoint's option, with `authorize(request, client)` answering `boolean \| { resources }` for an authenticated confidential client; and the RFC 7662 answer of `oauth.introspect(params, { resources? })` |
| `OAuthResourceSelector`, `OAuthResourceRevocation` | The argument and the answer of `store.revokeGrantsByResource(selector, at, { dryRun? })`: `{ equals }` or `{ differs }` (exactly one, a string), and the `{ grants, accessTokens, refreshTokens }` counts it revoked or, with `dryRun`, would revoke |
| `AccessTokenScopesHook`, `AccessTokenScopesContext` | The `accessTokens.scopes` option: `{ subject, subjectType?, clientId, audience, scopes }` in, a subset of `scopes` out (narrow only: a wider result is a `TypeError`, an empty one `invalid_scope`) |
| `AccessTokenClaimsHook`, `AccessTokenClaimsContext`, `RESERVED_ACCESS_TOKEN_CLAIMS` | The `accessTokens.claims` option: `{ subject, clientId, scopes, audience, authorizationDetails, authTime?, acr?, amr? }` in, extra JWT claims out; the thirteen reserved claims (`cnf`, `act` and `may_act` included) are refused with a `TypeError` |
| `OAuthTokenResponseHook`, `OAuthTokenResponseContext`, `STANDARD_TOKEN_FIELDS` | The `tokenResponse` option: data in (tokens, client, user, scopes, grant, `nonce`, `authTime`, `amr`, `acr`, `sid`), extra fields out; the five standard fields are refused |
| `OAuthClientCredentials`, `OAuthClientInfo`, `OAuthClientLookup`, `OAuthNewClient`, `OAuthCreatedClient`, `basicCredentials()` | Client authentication: the decoded Basic credentials, a client without its `secretHash`, the `client()` lookup an end-session endpoint needs, `createClient`'s input and answer, and the header reader |
| `OAuthOpenIdFields`, `OAuthClientAuthMethod` | The optional record fields (`nonce`, `authTime`, `amr`, `acr`, `sid`) and `'none' \| 'client_secret_basic'` |
| `hashOAuthSecret()`, `mintOAuthSecret()`, `s256Challenge()` | The `sha256` hex a store holds, a new secret, and the PKCE challenge of a verifier |
| `createClientMetadataFetcher()`, `ClientMetadataError` | The guarded fetcher of Client ID Metadata Documents; `ClientMetadataError` carries `reason` and `clientId` as properties, its message names neither |
| `createOAuthIssuers({ resolve, build, endpoints?, instrument?, cache?, clock? })` | Several issuers in one process (`instrument(server, resolved)` wraps each built server once, e.g. with `instrumentOAuth` from `@softistx/janus-telemetry`): `{ handle(request), serverFor(request), evict(issuer) }` (`handle` only when `endpoints` is given) over a per-issuer LRU cache of built servers (`cache.max` default `100`, `cache.idle` default `'1h'`). `resolve` answers `{ issuer, version }` or `null` (404), `build` answers the `createOAuthServer` options and runs on a miss or a new `version`. [Guide](docs/guide/issuers.md) |
| `redirectUriProblem()`, `backchannelUriProblem()`, `redirectUriAllowed()`, `redirectUriMatches()`, `isPublicAddress()`, `isMetadataClientId()` | The redirect URI and address rules the registration paths apply |
| `createGuardedFetch({ resolve?, transport?, allowHosts?, allowPorts? })` | A `(url, init) => Promise<Response>` that requires `https:`, resolves the host, refuses the name when any address is not public (`ClientMetadataError`), and connects only to the checked addresses; `allowHosts` (exact names or `*.example.com`) and `allowPorts` narrow it further; a string, bytes or `URLSearchParams` body is sent, a Blob, a stream or `FormData` is a `TypeError`; a malformed `allowHosts` entry (empty, scheme, path, port, bare `*.`) is a `TypeError` too. `@softistx/janus-oidc`'s back-channel logout uses it by default |
| `@softistx/janus-oauth/graphql` | `oauthTypeDefs`, `oauthAdminTypeDefs`, `oauthResolvers({ oauth: server \| (ctx) => server, freshWithin?, scopeLabels?, userType?, admin?, adminFreshWithin?, bound?, beforeUserCodeLookup?, beforeApprove?, approveOptions? })`; the device fields `oauthDeviceRequest`, `approveOAuthDeviceRequest`, `denyOAuthDeviceRequest` |
| `@softistx/janus-oauth/conformance` | The suite an `OAuthStore` runs: `describeOAuthStores({ name, harness, runner })`, `runOAuthStoreCase`, the cases as data, `referenceOAuthStoreHarness()`, `SKIP_REASONS`, and the `OAuthStoreNeed` type of a case's `needs` (a list: normalise it with `[needs ?? []].flat()`); for a `SigningKeyStore`: `describeSigningKeyStores()`, `runSigningKeyStoreCase`, `signingKeyCases`, `referenceSigningKeyStoreHarness()` |

## Traps

**Pass the `Authenticated`, or the ID Tokens carry no `sid`.** `approve` and `approveDevice` default `sid` to the janus `session.id` and `authTime` to `session.authenticatedAt` of the `Authenticated` they are given. A bare `{ id }` user, or a hand-built session without an `id`, gives neither, so the code, the tokens and the ID Tokens carry no `sid` unless you pass `{ sid }` yourself; a client that registered `backchannel_logout_session_required` is then never sent a logout token. An empty or non-string `sid` is a `TypeError` before the request is consumed. Pass `authTime: null` when the session's time is not the proof's: no `authTime` is [recorded](docs/guide/openid-hooks.md#an-unknown-authentication-time).

**`accessTokens.scopes` spends the code before it answers.** An authorization code or a device approval is consumed before the hook runs, so a refusal (`invalid_scope` on an empty result, a `TypeError` on a widening or a bad answer) costs the client its code. A refused refresh leaves the refresh token valid and not rotated. The refresh token keeps the grant's scopes as the upper bound; only the access token is narrowed.

**An approval receipt stays on the server.** It names the grant and the hash of the code, and it drives a write: keep it where your own data is, never in a browser, a URL, a log or a response to the client. It is checked whole before any write and can never give a grant more than it holds at that moment, but it is not signed. An `approve` that throws answers no receipt.

**A store that drops authorization details widens a grant.** A transaction-scoped grant (a payment of one amount to one account) read back without its `authorizationDetails` is a broader grant than the user approved. Keep them on every record and answer a corrupt value with a throw, never as absent: the conformance cases check it ([store guide](docs/guide/store.md#authorization-details)). `upsertGrant` replaces a grant's details and removes them when the new grant has none. `OAuthServer` gains a required `authorizationDetailsTypes` (`[]` for none): a hand-built server double must add it.

**The client credentials grant is opt-in at every level, and revoking its grant does not cut a client off.** A server needs `clientCredentials: true` and a resource with `clientCredentials: true` (else `invalid_target`, `defaultResource` included); an API takes the tokens only with `bearerCaller({ clientCredentials: true })` or `authenticate(request, { resource, clientCredentials: true })`, else 401 `invalid_token`. `grants.revokeForClient` / `revoke` close the tokens a client-only grant holds, but the client's next request reopens the grant: cut a client off by deleting it, dropping `client_credentials` from its `grantTypes` or rotating its secret. The upgrade notes (a new required `OAuthServer.clientCredentials`, the `OAuthPrincipal` union, new enum members, a conformance case) are in [Troubleshooting](docs/troubleshooting.md#upgrading-to-the-client_credentials-grant).

**A `required` function is read per client, by `id`, synchronously.** `oauth.pushedAuthorizationRequests.required` and `oauth.dpop.required` read `false` when `required` is a function, and the metadata advertises `require_pushed_authorization_requests` only for `required: true`. Decide by the client's `id` only, never its `name`, which a registered client chooses itself. The function must answer a boolean synchronously (a promise, `undefined` or a string is a `TypeError` at the request) and must not throw: a throwing function fails the request closed. The type is exported as `OAuthClientRequirement`. [PAR](docs/guide/par.md#requiring-it), [DPoP](docs/guide/dpop.md#requiring-dpop)

**DPoP needs a replay cache or a nonce, and one cache across instances.** `dpop: {}` is a `TypeError`; the memory cache is per process, so several instances behind a load balancer each accept a proof once. Use `createMongoDPoPReplayCache(db)` (and `syncMongoOAuth(db)` first: four validators change). Behind a proxy the proof's `htu` is the public URL: set `issuer` to the public origin, and pass the public `url` to `authenticateRequest`. [Troubleshooting](docs/troubleshooting.md#dpop)

**`protectedResource({ dpop: { required: true } })` refuses nothing.** It shapes the challenge and the metadata; `bearerCaller` refuses an unbound bearer token (API keys pass), a caller of `authenticate` / `authenticateRequest` checks `principal.jkt !== null` itself, and tokens issued before `required` stay valid until they lapse.

**Token exchange widens types and is opt-in twice.** `OAuthClientGrantType` and the `tokenResponse` context's `grantType` gain the token-exchange URN (an exhaustive `switch` stops compiling), `RESERVED_ACCESS_TOKEN_CLAIMS` gains `act` and `may_act` (an `accessTokens.claims` hook that returned `act` now throws), `OAuthServer` gains a required `tokenExchange: boolean` (a hand-built server double must add it), and `OAuthPrincipal` and `BearerCaller` gain an optional `actor`: a delegated token's `userId` is still the user, so audit the actor too. Dynamic registration and metadata documents refuse the URN, an exchange never issues a refresh token, and a subject token and an actor token bound to different DPoP keys cannot be exchanged together. **A third-party store must pass `tokens.actor` and `grants.revokeClientForeign`**, or the actor is lost and revoking a client leaves its delegated tokens alive ([store](docs/guide/store.md#delegated-tokens-and-the-actor)). [Troubleshooting](docs/troubleshooting.md#token-exchange)

**`token_type` is `'Bearer' | 'DPoP'`.** An exhaustive `switch` over `OAuthTokenResponse['token_type']` or `OAuthIntrospection`'s stops compiling, `OAuthPrincipal.jkt` is `string | null`, and `cnf` is a reserved JWT claim.

**A client's `grantTypes` is enforced.** The authorization endpoint and the code and refresh grants refuse a client that does not list the grant (`unauthorized_client`, before the code is spent or the refresh token rotated). Absent means `authorization_code` and `refresh_token`, but an **explicit list is taken as written**: `[DEVICE_GRANT]` or `['authorization_code']` alone cannot refresh, and the code and device grants give it **no refresh token**: the token response has no `refresh_token` key, nothing is stored, and the `tokenResponse` hook sees `tokens.refreshToken: null`. List `'refresh_token'` for a client that refreshes ([migration](docs/guide/refresh-and-grants.md#a-clients-granttypes)). A list with neither `authorization_code` nor the device URN (`[]`, `['refresh_token']`) is refused at `createClient` (`TypeError`) and at registration (`invalid_client_metadata`).

**Versions up to 0.23.5 treat the optional peers as required.** Their package document lacks `peerDependenciesMeta` ([details](docs/troubleshooting.md#optional-peers-are-installed-as-required)), so Bun installs `@softistx/janus-graphql` and `graphql` even when you do not use them. `bun install --omit=peer` skips them, but it also skips the required peers: add those back with `bun add @softistx/janus typescript`, plus `graphql @softistx/janus-graphql` only for the GraphQL resolvers.

**`bearerCaller` and `OAuthPrincipal`:**

- **Service keys are opt-in**: `bearerCaller({ accounts: auth, oauth, resource, serviceKeys: true })` (`auth` configured with `apiKeys.service`) also accepts an object's service key and answers it as `{ kind: 'service-key', id, name, userId: null, scopes, bound, lastUsedAt, details? }`: no user, `bound` is its owner (pin the request to it), `scopes` what it may do, `lastUsedAt` when it last called. Narrow on `kind`; without `serviceKeys` the caller's type and behaviour are unchanged and a service key is a 401.

- `bearerCaller` asks `@softistx/janus` first (`authenticate(request, { apiKey: true })`), so it needs `janus({ apiKeys })`: without API keys configured that call throws a `TypeError`. A bearer that is not shaped like a key is looked up as a session before the OAuth token, so a session-store outage answers 503 for OAuth callers too.
- `oauth.authenticate()` reads the client to fill `clientName`: one more store read per call, and a failing client read fails the authentication (`StoreFailure`, a 503 through `bearerCaller`).

**Signing keys** ([guide](docs/guide/keys.md#traps)):

- The store holds the private JWK: encrypt it at rest in an adapter.
- Never log a `SigningKeyRecord`, a `findKeys` or a `findCurrentKey` answer; only `publicJwks()` leaves the process.
- `retireAfter` must be at least your longest access token lifetime, and `lead` at least the longest your JWKS is cached.
- `every` must be longer than `lead`, or `rotateSigningKeys()` throws a `TypeError`.
- Verification and `publicJwks()` read `findPublicKeys`, which holds no private JWK and decrypts nothing; signing calls `findCurrentKey`, which decrypts one key, and only rotation calls `findKeys`.
- `findKeys`, `findCurrentKey`, `findPublicKeys` and `publicJwks` take `now`: a store never reads a clock.
- A custom `SigningKeyStore` must implement `findCurrentKey(now)` (the `current` key with its private JWK, `null` when none); `assertSigningKeyStore` names it when missing.

**JWT access tokens** ([guide](docs/guide/jwt.md#traps)):

- An offline check of the signature misses a revocation (a revoked grant, a deactivated user): call `oauth.authenticate()` or introspect when that matters.
- Run `rotateSigningKeys()` before the first token, or the token endpoint answers 503 `temporarily_unavailable` (`NoSigningKeyError`, [troubleshooting](docs/troubleshooting.md#temporarily_unavailable-createoauthserver-no-current-signing-key-run-rotatesigningkeys-before-issuing-jwt-access-tokens)).
- Keep `retireAfter` at least `lifetimes.accessToken`: a token outlives a key that left the JWKS and then fails.
- Introspection is off unless `introspection.authorize` is given, and answers only an authenticated confidential client (`client_secret_basic`): a hook that authenticated callers by the `Authorization` header must move to a confidential client per resource server. Answer `{ resources }` rather than `true` so a resource server learns nothing of other resources' tokens (RFC 7662 §4).

**Consent and scopes** ([guide](docs/guide/authorization.md)):

- A request must ask for at least one scope: `/authorize` and `/device_authorization` without `scope` answer `invalid_scope` (send `scopes_supported`), and a resource declared with `scopes: []` is a wiring `TypeError` unless it declares an authorization detail type. At `/authorize` and `/par` a request with `authorization_details` needs no scope (the device endpoint reads details too, up to 8 KiB).
- **A JWT access token shows its details to whoever holds it.** With `accessTokens: { format: 'jwt' }` the `authorization_details` claim is readable by the client and anyone it hands the token to: keep a detail to what the holder may know (payee names and account numbers are personal data). Put details in `/par` rather than in the `/authorize` URL, which logs and history keep.
- **The consent screen must show every authorization detail.** `approve` allows all of `AuthorizationView.authorizationDetails` unless told otherwise, so a screen that renders only the scopes approves an unseen payment. Render each one, and pass the subset the user kept. A re-consent replaces the grant's details and revokes its tokens when it leaves one out.
- `approve` and `approveDevice` refuse an empty `scopes` with an explicitly empty `authorizationDetails` (`{ scopes: [], authorizationDetails: [] }`) with `invalid_scope` before anything is decided, and the request stays pending; `{ scopes: [] }` alone is the consent "no scope", which a request that asked for details allows (the token then carries the details only), and which is refused as `invalid_scope` when nothing else is allowed: allowing nothing is `deny`, never `approve(…, { scopes: [] })`, which used to revoke the grant the user already gave. `approveOAuthRequest` answers `BAD_USER_INPUT` for `scopes: []`. `approveOAuthDeviceRequest` answers it before the lookup, whatever the code, for `scopes: []` with no non-empty `authorizationDetails` selected; a request that asked only for details is approved by omitting `scopes`, or with `scopes: []` and a non-empty selection, and whatever `approveDevice` refuses after the lookup is `NOT_FOUND`.
- **A consent that asked for no details keeps the standing grant's details.** A consent whose request asked for no details keeps the standing grant's details and revokes nothing. A user drops standing details only through grant revocation (`oauth.grants.revoke`).

**Client authentication and OpenID hooks** ([guide](docs/guide/client-authentication.md#traps)):

- A confidential client's secret is shown once, by `createClient()` or registration; the store keeps `sha256(secret)`. A public client that sends a secret, a secret in the body (`client_secret_post`) or a Basic header that cannot be read is `invalid_client`, never ignored; a failed authentication does not spend a code.
- `tokenResponse` cannot set `access_token`, `token_type`, `expires_in`, `refresh_token` or `scope` (a `TypeError`); it runs before the tokens are stored, so a failure stores none. The grant record does not carry `nonce`, `authTime`, `amr`, `acr` or `sid`: the code and the tokens do, and a refresh keeps them.
- A store written before these fields keeps working but drops them: `describeOAuthStores()` now checks the round trip, so a custom store must persist the optional keys to pass.

**Several issuers** ([guide](docs/guide/issuers.md#traps)):

- `resolve` runs on every request and must be cheap: answer `{ issuer, version }` from data you cache, never options. `build` is the expensive part and runs once per issuer and `version`; change `version` whenever the issuer's configuration changes, or the old server keeps answering until it is evicted or idle.
- The cache is in this process only. Behind several processes, each builds its own; a changed `version` reaches each on its next request.
- `build` must answer the resolved `issuer`; any other is a `TypeError`. Give every issuer its own store object (or a partition of one): a store already serving another issuer is a `TypeError`.
- While a version rolls out across processes `resolve` may alternate `v1`/`v2` and each flip rebuilds; an older version arriving after a newer one replaces it.
- Janus reads no forwarded header. `resolve` reads the `Host` you trust; a spoofed one picks another tenant's server.
- A failure in `resolve` or `build` rejects (a 500 in your framework), never 404: only `null` from `resolve` is "no such issuer".
- Idle eviction has no timer: an entry past its idle time is dropped at the next lookup.

**Pushed authorization requests** ([guide](docs/guide/par.md)):

- A `request_uri` works once and lives `lifetimes.pushedRequest` (60 s): the client pushes right before it redirects the user, and pushes again after any `invalid_request_uri`. It is shown to the user, never redirected.
- At `/authorize`, every parameter but `client_id` and `request_uri` is ignored when a `request_uri` is present, and `client_id` must be the pusher's.
- A store failure between the consume and the insert of the pending request spends the `request_uri`: the client pushes again.
- A client that requires PAR on a server without `pushedAuthorizationRequests` can never be served (its `/authorize` is refused: "this server does not offer"). A client metadata document cannot set the flag.
- A third-party store must pass the conformance cases `requests.opaqueId` and `clients.requirePushedAuthorizationRequestsRoundTrip`; `lifetimes.pushedRequest` longer than `lifetimes.request` is a wiring `TypeError`.

**Device authorization** ([guide](docs/guide/device.md#security)):

- **Throttle user-code entry.** About 2.5 x 10^10 codes live 10 minutes: install `beforeUserCodeLookup` in `oauthResolvers()`, or throttle `deviceRequest`, `approveDevice` and `denyDevice` yourself; count the misses and require a signed-in user. A live code and a dead one differ slightly in timing (the client is read only for a live one), so throttle whatever the answers look like.
- Anyone holding a user code can deny it: `denyDevice` checks no approver, as RFC 8628 has none.
- A database dump lets an attacker recover the user codes (the hash of 34 bits can be reversed offline); the device codes are hashed too but have 256 bits.
- Phishing (RFC 8628 §5.4): the page shows the client's name, id and host, the scopes and every authorization detail; it never approves from `verification_uri_complete`; approving needs a fresh sign-in (`STEP_UP_REQUIRED`).
- A client opts in: without `urn:ietf:params:oauth:grant-type:device_code` in `grantTypes` it gets `unauthorized_client`. List `'refresh_token'` too for a device that refreshes: with `[DEVICE_GRANT]` alone the token answer has no `refresh_token`. The endpoint and the grant exist only when `deviceAuthorization` is set: unset, the grant answers `unsupported_grant_type` and GraphQL answers `NOT_FOUND`.
- `createOAuthServer` throws a wiring `TypeError` when `deviceAuthorization` is set over a store without the device capability (all four methods or none).
- `approveDevice` records the decision first and stores the grant only on a win: a deny or another approval that wins the race makes it throw `invalid_request` and it writes no grant. One exception: a consent that narrows the standing grant revokes that grant's tokens **before** the decision (the revoke would otherwise spend the approval just won), so a loser of that race has already swept them. With a store that has the [undo capability](docs/guide/store.md#undoing-an-approval-optional-capability), an approval writes the standing grant, or closes it to narrow it, only as it was read before the decision: if it changed, the approval is withdrawn and the call throws `invalid_request` (and if the device took its tokens meanwhile, the grant is revoked, with `'approval.raced'` unless it had been revoked already). Without it, a concurrent narrowing between the read and a keep-standing approval (the request asked for no details, the standing grant's are kept) can leave the wider list on the grant record; no token gains a detail.
- **Answer every `approveDevice` refusal the same way.** An app wiring its own transport must answer every `approveDevice` refusal the same way (as the GraphQL `approveOAuthDeviceRequest` resolver does, `NOT_FOUND`), or a refusal tells a live code from a dead one.
- `revokeGrant`, `revokeUserGrants`, `revokeClientGrants` and `revokeGrantsByResource` also spend the approved device authorizations they cover (of the grant, the user, the client or the resource; not under `dryRun`): a held code then answers `denied` (`access_denied`) and revokes nothing, so a re-approval, which opens a new grant under a new id, keeps its own tokens. `revokeGrant` takes `{ spare }`, the user-code hash of the approval being given right now, which it leaves unspent.
- A `StoreFailure`, or a throwing `tokenResponse` hook, after the poll consumed the record makes the client's retry a replay: the grant is revoked (a double poll does it too, by design). Once the store has dropped the record (Mongo's TTL, 24 h after expiry, or the memory sweep) a replay answers `invalid_grant` without revoking.
- Dynamic registration refuses the device URN (`invalid_client_metadata`) unless `deviceAuthorization.dynamicClients` is `true` (default `false`): an anonymous client could otherwise put a code you did not vet on your verification page.
- `lifetimes.deviceCode` and `lifetimes.devicePollInterval` must be above zero (a wiring `TypeError`).
- In GraphQL every miss (unknown, lapsed or decided code, an unasked scope or authorization detail on approve, the option off) answers the same `NOT_FOUND`: send `scopes` and `authorizationDetails` taken from `oauthDeviceRequest`.
- `authorizationDetails` in GraphQL is a JSON array string (the package defines no JSON scalar): `null` when the request asked for none, and on approve the elements to allow, taken from the view. Render every one.

**The memory store forgets on restart.** `createMemoryOAuthStore()` is for
tests: every grant, refresh token and registered client is gone with the
process, and every connected application is signed out. Use
`@softistx/janus-oauth-mongo`, or an adapter that passes the conformance suite.

**A store outage is a 503, never a 401.** `authenticate` rejects when the store
cannot answer. Answering `401` there sends a healthy client to re-authorize;
only `null` means "no valid token" - and `null` also covers a token whose grant
no longer allows any of its scopes (a narrower re-consent), which `scopes` in the
answer never exceeds.

**The client's name is whatever it claims.** The consent screen must show
`client.id` and its `host`, and `redirectHost`, beside the name, or a phishing
client reads as a trusted one.

**`authorize` and `register` take requests from anyone.** `authorize` fetches a
client's metadata document when that path is on, and `register` creates a
client when dynamic registration is `'open'`: rate-limit both.

**A metadata fetch connects to the address it checked.** The default transport
pins the connection, so a host that answers differently a second time (DNS
rebinding) is not reached. A `fetch` you inject gets the checked addresses as
its third argument and must connect to one of them: a `fetch` by URL resolves
the name again. Any port is allowed unless you set `allowPorts` (`[443]`), and
`allowHosts` narrows the hosts.

**A spent refresh token shown again revokes the grant.** A client that retries
a refresh it did not see the answer of, or refreshes twice at once (two
instances of one back end serving side by side during a rolling deploy, say),
loses its access, by design: reuse is how a stolen token is told.
`lifetimes.refreshReuseGrace` (off by default, at most `'60s'`) tolerates the
reuse for that long after the rotation, at most 20 times per spent token. The
cost: whoever holds a copy of the token and uses it inside the window gets a
chain of their own, up to `refreshTokenMax`, which later reuse detection no
longer exposes; revoking the grant ends every chain. Set the smallest window that
covers your client's real races, a few seconds, and watch the tolerated events.
The store must implement `claimRefreshReuse`
([guide](docs/guide/refresh-and-grants.md#a-grace-for-concurrent-refreshes)).

**Revoking a refresh token ends one sign-in, not the grant.** `/revoke` closes
the tokens born of the same code or device exchange; the user's other sign-ins
to that client and resource keep theirs. To end everything, call
`oauth.grants.revoke`. The whole grant is also revoked by a store without
`revokeTokenChain`, and for a refresh token issued before the upgrade
([guide](docs/guide/refresh-and-grants.md#what-a-chain-is)).

**`{ differs }` revokes every other resource.** `revokeGrantsByResource({ differs: current })` closes the grants and tokens of every resource the server serves but `current`; `createOAuthServer` takes several. Use it only on a single-resource server. A server with several resources calls `{ equals: old }` once per old URL, after a `dryRun` count.

**A resource is its canonical URL.** `resources` keys and the `resource` a
client sends must be the same string, with no trailing slash: a token is bound
to exactly one.

**An approval needs a fresh session when `freshWithin` is set.** `approve` then
wants the `Authenticated` that `consent()` answers, not a bare user, and an
older session is refused for your step-up to answer. In the GraphQL resolvers, `adminFreshWithin` opts the admin revoke into the same check (off by default).

**A store holds hashes, never a secret.** Pass `hashOAuthSecret(token)` to the
store's lookups and records; a store that was given the token itself keeps a
replayable secret.

## Documentation

- [Guides](docs/README.md) — the authorization flow, registration, refresh and grants, endpoints and MCP, GraphQL, the store, end to end
- [DPoP](docs/guide/dpop.md) — RFC 9449: turning it on, replay cache or nonce, binding at the token endpoint, refresh rules, the resource side, the refusals
- [Token exchange](docs/guide/token-exchange.md) — RFC 8693: enabling it, the request, the policy, `act`, DPoP, revocation, the refusals
- [Pushed authorization requests](docs/guide/par.md) — RFC 9126: pushing the request, `request_uri`, requiring it per server or client, the errors
- [Device authorization](docs/guide/device.md) — RFC 8628: the flow, the verification page, polling, the security rules
- [Authorization details](docs/guide/authorization-details.md) — RFC 9396: declaring types with a Standard Schema, the client opt-in, the limits, the request at `/authorize`, `/par` and the device endpoint, consent, the token endpoint, refresh, token exchange, revocation, the JWT claim, introspection, the principal and the refusals
- [Client credentials](docs/guide/client-credentials.md) — RFC 6749 section 4.4: enabling it, the client's scopes, the request, the audience, DPoP, revocation, the hooks, the refusals
- [Events](docs/guide/events.md) — the `events` option, the twelve types, what they hold, a failing listener
- [Signing keys](docs/guide/keys.md) — rotation, the JWKS, writing an adapter
- [JWT access tokens](docs/guide/jwt.md) — the option, the claims, the JWKS and introspection endpoints, verifying
- [Several issuers](docs/guide/issuers.md) — `createOAuthIssuers()`, the cache, versions and the traps
- [Troubleshooting](docs/troubleshooting.md) — by the message you see
- [Roadmap](docs/roadmap.md) — what is next, and what is not planned
- Words: the words of [`@softistx/janus`'s vocabulary](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/vocabulary.md) keep their meaning; [docs](docs/README.md) lists the words this package adds. When a message surprises you, troubleshooting has an entry per message.

## Type safety, counted

**One hundred and twenty-nine plausible mistakes, one hundred and twenty-nine refused at compile time.**
`test/types/` (`server/`, `keys/`) holds one `@ts-expect-error` per mistake, beside the
wiring that must keep compiling (`createOAuthServer` over `janus()`'s result,
`oauthResolvers`, both registration policies): a `freshWithin` written as a bare
number or as `'5 minutes'`, resolvers with no `oauth`, a registration policy
that is `'closed'`, a `redirectUris` that is one string, a
`codeChallengeMethod` other than `'S256'`, a client `source` that is neither
`'registered'` nor `'metadata'`, a `countClients` asked for such a `source`, a store missing `rotateRefreshToken`, no
`issuer` or `resources`, a resource whose `scopes` is a string, an `OAuthError`
code RFC 6749 does not define, a push to a record's `redirectUris`, an `OAuthResourceSelector` with both keys or with neither (`{ equals }` and `{ differs }` alone keep compiling), a signing algorithm other than `ES256` or `EdDSA`, `serviceKeys: false`, a service-key caller used as a `BearerCaller` before narrowing on `kind`, a `SigningKeyStore` missing `promote`, a `NewSigningKey` that is already `'retired'`, a private JWK passed where a `PublicJwk` is expected, `accessTokens: { format: 'jwt' }` with no `keys`, an access token format that is neither `'opaque'` nor `'jwt'`, `keys` given to opaque tokens, an introspection `authorize` that answers a string, a `resolve` that answers no `version`, a `build` that answers a server instead of options, an issuers cache `idle` that is not a duration, an `evict` of a number, a `handle` on issuers built without `endpoints`, a client authenticating with `client_secret_post`, a `defaultResource` that is a flag, a `tokenResponse` hook that answers a string, a `clientCredentials` that is an object or a grant type written `'clientCredentials'`, a `createClient` with `private_key_jwt`, a `bound` given as its id alone or without its `type`, a write to an `OAuthBound`'s field, a read of `principal.bound.id` without the `null` check, a `bearerCaller` result used as a caller before narrowing out the `Response`, a `bearerCaller` with no `resource`, and a `bound` resolver option whose `allowed` is a flag or missing, and, for the device grant, a grant type written `'device_code'` instead of its URN, `deviceAuthorization: {}` or with a `URL` as its `verificationUri` or a non-boolean `dynamicClients`, a `lifetimes.deviceCode` of `'10 minutes'`, a `beforeUserCodeLookup` that is a label, not a function, an `approveDevice` that binds to a bare id or takes a numeric user code, a `decideDeviceAuthorization` decision that is approved with no `grantId` or is neither approved nor denied, a `pollDeviceAuthorization` with no `expect` or an `expect` with no `resource`, and a hand-built `OAuthDeviceRequestView` with no `authorizationDetails` or a write to it; and, for pushed authorization requests, a `pushedAuthorizationRequests` that is a boolean, a `required` that is a word or a function answering a string, a `lifetimes.pushedRequest` of `'60 seconds'`, a client's `requirePushedAuthorizationRequests` that is a word, a write to the answer's `requestUri`, an `expiresIn` read as a string and a `pushAuthorizationRequest` given a bare client id; and, for token exchange, a `tokenExchange` that is a flag or has no `policy`, a grant type written `'token-exchange'` instead of its URN, a policy with no `mode` or a mode that is neither `'delegation'` nor `'impersonation'`, a policy's `scopes` that is a string, a hook that answers a string, and a write to the context's `subject.userId` or push to its `scopes` or `authorizationDetails`, a policy's `authorizationDetails` written as wire text and a hand-built `subject` with no `authorizationDetails`; and, for authorization details, a detail with no `type` or a numeric one, `locations` written as one string, a function or a `Date` as a detail field, a declared type with no `schema`, `authorizationDetails` written as a list of names, an error code misspelled `invalid_authorization_detail`, a resource with no `scopes`, a hand-built `OAuthPrincipal` or `BearerCaller` with no `authorizationDetails`, a push to the details of a principal, a claims hook context or a `tokenResponse` hook context, a token response whose `authorization_details` is the wire text, an inactive introspection answer read for its `authorization_details` (the [authorization details guide](docs/guide/authorization-details.md) explains each), and, for post-logout URIs, a `createClient` whose `postLogoutRedirectUris` is one string or holds a non-string; and, for undoing an approval, an outcome read as a boolean, `undoApproval` given a user id or a grant id instead of the user and the receipt, a receipt whose `expiresAt` is a `Date`, an `OAuthApprovalRef` with both hashes or with neither, and a `restoreGrant` without `previous`.

The device store methods (`insertDeviceAuthorization`, `findDeviceAuthorization`, `decideDeviceAuthorization`, `pollDeviceAuthorization`) are optional on `OAuthStore`, like `listBoundGrants`, so the compiler cannot say that a store has all four or none: that is a run-time check (`assertOAuthStore` throws a `TypeError` naming the missing one, and `createOAuthServer({ deviceAuthorization })` one over a store with none).

## Licence

MIT
