# Client credentials (RFC 6749 section 4.4)

This page is for a back end that needs an access token of its own, with no user: a job, a sync service, a machine-to-machine call. It covers the server option, the client, the request, the token, DPoP, revocation and every refusal.

## The smallest complete example

Opt in three times: the server option `clientCredentials: true`, the resource's `clientCredentials: true`, and the client's `grantTypes`. The API opts in a fourth time, where it reads the token (see [What the API sees](#what-the-api-sees)).

```ts
import {
	CLIENT_CREDENTIALS_GRANT,
	createMemoryOAuthStore,
	createOAuthServer,
} from '@softistx/janus-oauth';
import { auth } from './auth'; // yours: the `OAuthAuth` of your janus instance

const oauth = createOAuthServer({
	auth,
	store: createMemoryOAuthStore(),
	issuer: 'https://id.example.com',
	resources: {
		'https://api.example.com/mcp': { scopes: ['read', 'write'], clientCredentials: true },
	},
	defaultResource: 'https://api.example.com/mcp', // must opt in too, to be this grant's default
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
// answer.access_token, answer.token_type 'Bearer', answer.scope 'read'; no refresh_token, no id_token
```

`createOAuthEndpoints(oauth).token` dispatches on `grant_type`, so a mounted token endpoint serves the grant with no further wiring.

## The server option

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `clientCredentials` | `boolean` | `false` | `true` serves the grant and lists it in the metadata's `grant_types_supported`. Off, the token endpoint answers `unsupported_grant_type`. Anything but a boolean is a `TypeError` |

`oauth.clientCredentials` reads it back as a `boolean`.

The grant is also per resource, so a machine's token never reaches an API that did not ask for it:

| Resource option | Type | Default | Effect |
| --- | --- | --- | --- |
| `resources[url].clientCredentials` | `boolean` | `false` | `true` lets the grant issue tokens for this resource. A request for another resource is `invalid_target`, and so is a request without `resource` when `defaultResource` has not opted in. With the server option on, at least one resource must opt in, else a `TypeError` |

## The client

A client may use the grant only when all of these hold:

- it is confidential: `tokenEndpointAuthMethod: 'client_secret_basic'` (this package authenticates with the Basic header only; `client_secret_post` and `private_key_jwt` are not supported);
- its `grantTypes` lists `CLIENT_CREDENTIALS_GRANT` (an absent list means the code and refresh grants only);
- the server has `clientCredentials: true`.

| `createClient` option | Type | Default | Effect |
| --- | --- | --- | --- |
| `allowedScopes` | `string[]` | none | The scopes the client may ask for at this grant. A request is cut to them. Non-empty strings with no space; duplicates are removed |
| `defaultScopes` | `string[]` | none | The scopes a request with no `scope` gets. Within `allowedScopes` |

Both fields exist only for a client that lists the grant. A client without `allowedScopes` can ask for none: every request is `invalid_scope`. `createClient` refuses a wiring mistake with a `TypeError`; the messages are in [Troubleshooting](../troubleshooting.md#typeerror-client-credentials-wiring).

The record has the same two optional fields (`OAuthClientRecord.allowedScopes`, `defaultScopes`), so a store you fill by hand sets them too:

```ts
await store.upsertClient({
	...client,
	grantTypes: [CLIENT_CREDENTIALS_GRANT],
	allowedScopes: ['read', 'write'],
	defaultScopes: ['read'],
});
```

`store.upsertClient` skips `createClient`'s checks. The grant still refuses a public client at the token endpoint.

Dynamic registration (`/register`) and client metadata documents never register the grant: they answer `invalid_client_metadata`. See [Client registration](registration.md).

## The request

`POST /token` with the Basic header and a form body:

```text
grant_type=client_credentials
scope=read write      (optional: the client's defaultScopes when absent)
resource=https://api.example.com/mcp   (optional: the server's defaultResource when absent)
```

| Parameter | Effect |
| --- | --- |
| `scope` | Space-separated. Every scope must be one the resource offers, else `invalid_scope`. The token holds the asked scopes that are also in the client's `allowedScopes`; the others are dropped (RFC 6749 section 3.3), and an empty result is `invalid_scope` |
| `resource` | RFC 8707. The audience of the token. Without it, `defaultResource` of the server; a resource the server does not serve, or that did not opt in with `clientCredentials: true`, is `invalid_target` |
| `authorization_details` | Not accepted: `invalid_request` |

## The token

```ts
import { decodeJwt } from 'jose';

const claims = decodeJwt(answer.access_token);
// { iss, sub: client.id, client_id: client.id, aud: 'https://api.example.com/mcp', scope: 'read', ... }
```

- The subject is the client: `sub` (JWT) and introspection's `sub` are the client id.
- No `refresh_token`, no `id_token` (`@softistx/janus-oidc` adds none for this grant; see [OpenID Connect hooks](openid-hooks.md)), no authorization details.
- The format follows the server: an opaque string, or a JWT with `accessTokens: { format: 'jwt', keys }`.
- A client asks again when the token lapses; there is nothing to refresh.

### What the API sees

An API takes these tokens only when it opts in. Without the opt-in a client-only token is a 401 `invalid_token`, as a service key is without `serviceKeys: true`.

```ts
const callerOf = bearerCaller({
	accounts: auth,
	oauth,
	resource: mcp,
	clientCredentials: true, // opt in
});
const caller = await callerOf(request);
if (!(caller instanceof Response) && caller.kind === 'client') {
	// caller.userId is null; caller.clientId, caller.scopes: no user stands behind this call
}

// Or without bearerCaller:
const principal = await oauth.authenticate(request, {
	resource: 'https://api.example.com/mcp',
	clientCredentials: true,
});
if (principal?.subjectType === 'client') {
	// OAuthClientPrincipal: principal.clientId, principal.scopes; no userId
}
```

`OAuthPrincipal` is a union on `subjectType`: the user branch has `userId` (and `subjectType` absent), the `'client'` branch has none. `@softistx/janus-oidc`'s `userinfo` does not opt in: it answers a client-only token with 401 `invalid_token`. The hooks see the subject (`context.subjectType`, `'client'`) in `accessTokens.claims` and `tokenResponse`:

```ts
accessTokens: {
	format: 'jwt',
	keys,
	claims: (context) => (context.subjectType === 'client' ? { kind: 'service' } : {}),
},
```

A token is live only while its client is: introspection and `authenticate` answer inactive when the client was deleted, no longer lists `client_credentials`, or no longer allows a scope the token holds.

### Grants and revocation

The token lives under a synthetic grant: `userId` is the client id, one per client and resource, holding every scope the client may ask for on that resource. So the usual tools work:

- `oauth.revoke({ token }, credentials)` closes one token (RFC 7009);
- `deleteClient` closes every token of the client, and a token also goes inactive once its client is deleted, drops `client_credentials` from its `grantTypes`, or no longer allows its scopes (a request in flight when that happens revokes the token it just stored and answers `unauthorized_client`);
- **revoking the grant (`grants.revokeForClient`, `revoke` of its grant) does not cut the client off**: it closes the tokens issued so far, but the client's next request reopens the grant. To cut a service off, delete the client, drop `client_credentials` from its `grantTypes` or rotate its secret (each is effective at once, for the tokens already issued too);
- the subject test is structural (`userId` equals `clientId`), which holds because `createClient` ids and user ids come from different minters. A store that registers a client under a user's id by hand breaks it: never do that.

A client-only grant shows in `oauth.grants` admin lists with `userId` equal to `clientId`.

## DPoP

With the `dpop` option, the grant takes the proof as the trailing argument, like the other grants:

```ts
const answer = await oauth.exchange(
	{ grant_type: CLIENT_CREDENTIALS_GRANT },
	{ clientId: client.id, clientSecret: clientSecret ?? '' },
	{ proof, method: 'POST', url: 'https://id.example.com/token' }, // the DPoP header, yours
);
// answer.token_type === 'DPoP', introspection cnf.jkt is the proof key
```

A client created with `dpopBoundAccessTokens: true` (or a server with `dpop: { required: true }`) without a proof is refused with `invalid_dpop_proof`. See [DPoP](dpop.md).

## Events

A successful request emits `oauth.token.issued` with `clientId` and no `userId`; `data` holds `grantId`, `resource` and `scopes`. See [Events](events.md).

## Every refusal

| Error | Message | When |
| --- | --- | --- |
| `unsupported_grant_type` | `the client_credentials grant is not enabled on this server` | the server option is off |
| `invalid_client` | `client authentication failed` | no credentials, a wrong secret, an unknown client or a public client |
| `unauthorized_client` | `this client is not registered for the client credentials grant` | the client's `grantTypes` leaves the grant out |
| `invalid_request` | `authorization_details is not accepted by the client_credentials grant` | `authorization_details` was sent |
| `invalid_target` | `resource is not one this server issues tokens for`, `this resource does not accept the client_credentials grant (resources[url].clientCredentials)` | `resource` names a resource the server does not serve or that did not opt in |
| `unauthorized_client` | `the client was deleted or lost the client_credentials grant` | the client was deleted or dropped the grant while the request ran |
| `invalid_scope` | `scope names no scope`, `scope names a scope the resource does not offer`, `no scope is left: this client may not ask for them`, `scope is required: this client has no default scope the resource offers` | the scopes, as the messages say |
| `invalid_dpop_proof` | `this client requires DPoP-bound access tokens: send a DPoP proof` | a DPoP-bound client sent no proof |

## Mounting the token endpoint

```ts
import { Hono } from 'hono';
import { createOAuthEndpoints } from '@softistx/janus-oauth';

const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' }); // `oauth`: the server above
const app = new Hono();
for (const { method, path, handler } of endpoints.routes)
	app.on(method, path, (c) => handler(c.req.raw)); // POST /token serves every enabled grant, this one included
```

A user's code exchange and a service's token use the same endpoint; only the `grant_type` differs.

## Related

- [Client authentication](client-authentication.md): the Basic header and confidential clients.
- [Token exchange](token-exchange.md): a client-only token is not a subject token there.
- [The store](store.md): the new client fields and the conformance case.
