# Endpoints and MCP

`createOAuthEndpoints(oauth, options)` turns an `OAuthServer` into fetch-style
handlers, `(Request) => Promise<Response>`, that any framework can mount. The
package adds no dependency and `@softistx/janus-hono` does not change: this is the
whole mount.

```ts
import { createOAuthEndpoints } from '@softistx/janus-oauth';

const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' });
for (const { method, path, handler } of endpoints.routes)
	app.on(method, path, (c) => handler(c.req.raw));
```

## The handlers

| Handler | Route | Does |
| --- | --- | --- |
| `metadata` | `GET /.well-known/oauth-authorization-server` (+ the issuer's path, RFC 8414 §3.1) | Serves the metadata document |
| `authorize` | `GET /authorize` | Validates, keeps the request pending, redirects to `consentUrl?request_id=…` |
| `token` | `POST /token`, form body | `authorization_code`, `refresh_token` and (with `deviceAuthorization`) `urn:ietf:params:oauth:grant-type:device_code` grants, and with `clientCredentials` the `client_credentials` grant, through `oauth.exchange()` |
| `register` | `POST /register`, JSON body | RFC 7591 through `oauth.registerClient()`; only when dynamic registration is on |
| `revoke` | `POST /revoke`, form body | RFC 7009 through `oauth.revoke()` |
| `deviceAuthorization` | `POST /device_authorization`, form body | RFC 8628 §3.1 through `oauth.authorizeDevice()`; only when the server has `deviceAuthorization`. [Device authorization](device.md) |
| `pushedAuthorizationRequest` | `POST /par`, form body | RFC 9126 §2.1 through `oauth.pushAuthorizationRequest()`; answers 201 with `request_uri` and `expires_in`; only when the server has `pushedAuthorizationRequests`. [Pushed authorization requests](par.md) |
| `jwks` | `GET /jwks.json` | The signing keys' JWKS; only with `accessTokens: { format: 'jwt' }`. [JWT access tokens](jwt.md) |
| `introspect` | `POST /introspect`, form body | RFC 7662 through `oauth.introspect()`; only with `introspection: { authorize }` |

Options: `consentUrl` (a path or an absolute URL, required; `//…` is refused), `endpoints`
(`authorize`, `token`, `register`, `revoke`, `deviceAuthorization`, `pushedAuthorizationRequest`, `jwks`, `introspect`: a path from the origin, or an
absolute `https:` URL; the default is the name above under the issuer's path),
`introspection`, `errorPage` and `onError`. `endpoints.urls` holds the absolute URL of each, as
the metadata announces it, and `endpoints.routes` the method and pathname to
route. Wrong options are a `TypeError` at wiring time.

### Metadata and the issuer

The document's `issuer` is exactly the one given to `createOAuthServer`, the
one sent as `iss` on every redirect (RFC 9207). The handler answers only at the
well-known path the issuer implies and a 404 elsewhere, so a document is never
served for an issuer it does not name: for `https://id.example.com/tenant-a`
that is `/.well-known/oauth-authorization-server/tenant-a`. A proxy that strips
a path prefix before your router needs that path to reach the handler intact.
The document announces `S256` only, `token_endpoint_auth_methods_supported:
["none", "client_secret_basic"]` (see [Client authentication](client-authentication.md)), both grants (and the device URN, with `device_authorization_endpoint`, when `deviceAuthorization` is set), `scopes_supported` (`oauth.scopes`: every scope any
resource offers; `oauth.issuer` is the issuer), `authorization_response_iss_parameter_supported`,
`pushed_authorization_request_endpoint` when `pushedAuthorizationRequests` is set (and `require_pushed_authorization_requests: true` when it is `required`), `registration_endpoint` when dynamic registration is on and
`client_id_metadata_document_supported` when metadata documents are, `jwks_uri` with JWT access tokens and `introspection_endpoint` when introspection is on, and `authorization_details_types_supported` (every type any resource declares, sorted) only when at least one is declared: see [Authorization details](authorization-details.md). It is
public: `Cache-Control: public, max-age=300` and `Access-Control-Allow-Origin: *`.

### authorize

The query is validated by `oauth.authorize()`. On success the user agent is
sent (302) to your consent screen with `request_id` added to its query; the
screen reads it with `oauth.consent()` and decides with `oauth.approve()` or
`oauth.deny()` ([Authorization](authorization.md)). An error is redirected to
the client **only once its redirect URI was checked** (with `error`,
`error_description`, `state` and `iss`); before that, an unknown client or a
redirect URI that does not match is answered 400 JSON, or rendered by your
`errorPage(error, request)`. GET only (RFC 6749 §3.1 makes POST optional).

### token and revoke

Parameters come from an `application/x-www-form-urlencoded` body only (RFC 6749
§3.2): a JSON body, another media type, a body over 16 KiB or a repeated
parameter is `invalid_request`; the query string is ignored. Success is JSON
with `Cache-Control: no-store` and `Pragma: no-cache` (§5.1); revoke answers
200 with no body, also for an unknown token or another client's.

Errors are `{ "error", "error_description" }` with status 400, or 503 for `temporarily_unavailable` (no current signing key, [JWT access tokens](jwt.md)). An `invalid_client`
from `/token`, `/revoke` or `/introspect` is always status 401 with
`WWW-Authenticate: Basic realm="oauth"` (§5.2), whether or not the request
sent an `Authorization` header; an unknown client in the body of a token
request is a plain 400 `invalid_grant`.

**An `invalid_grant` has one description**: "the authorization grant is
invalid, expired or revoked". The causes behind it (unknown token, token of
another client, spent token, revoked grant, wrong verifier) tell an attacker
what exists, so they are not sent. `onError(error, request)` receives each
refusal with its real description, for your logs. Anything that is not an
`OAuthError` (a `StoreFailure`) is rethrown for your framework's error handling.

`authorization_details` ([RFC 9396](authorization-details.md#the-token-endpoint)) is read at `/authorize` (4 KiB, in the URL), `/par` and `/device_authorization` (8 KiB), and at `/token` on the code and refresh grants, where it can only narrow; the answer carries `authorization_details` when the token holds some. A refusal is `invalid_authorization_details` (redirected at `/authorize`, JSON 400 elsewhere). Details at `/token` for a token exchange are `invalid_request`.

With `tokenExchange` set on the server, `/token` also serves the [token exchange grant](token-exchange.md) (`grant_type=urn:ietf:params:oauth:grant-type:token-exchange`, the client authenticated with Basic): the answer adds `issued_token_type`, never has a `refresh_token`, and the metadata lists the grant in `grant_types_supported` only then.

With `clientCredentials: true`, `/token` also serves the [client credentials grant](client-credentials.md) (`grant_type=client_credentials`, the client authenticated with Basic): a token of the client's own, with no user, no `refresh_token` and no `id_token`. The same handler dispatches on `grant_type`; the metadata lists the grant only when the option is on.

With `dpop` set on the server, `/token` reads the `DPoP` header (its `htu` is the public token URL) and answers `token_type: "DPoP"`; a `use_dpop_nonce` error carries a `DPoP-Nonce` header, and `/par` takes the header the same way. The metadata gains `dpop_signing_alg_values_supported`. See [DPoP](dpop.md).

`revoke` requires `client_id` next to the `token`; see
[Refresh, revocation and grants](refresh-and-grants.md).

### deviceAuthorization

POST only (405 otherwise). The client authenticates as at `/token` (a Basic header for a confidential client, `client_id` in the body for a public one); `scope` and `resource` are checked as `/authorize` checks them. Success is `no-store` JSON: `device_code`, `user_code`, `verification_uri`, `verification_uri_complete`, `expires_in` and `interval`. A client that does not list the device URN in its `grantTypes` is `unauthorized_client`. `endpoints.deviceAuthorization` is `undefined`, and the route absent, unless the server has the option. See [Device authorization](device.md).

### pushedAuthorizationRequest

POST only (405 otherwise), a form body. The client authenticates as at `/token` (a Basic header for a confidential client, `client_id` in the body for a public one); the other parameters are the ones `/authorize` takes and are checked the same way, but every refusal is a plain JSON 400 (401 for `invalid_client`), never a redirect. Success is 201, `no-store`: `request_uri` and `expires_in`. The client then sends the user to `/authorize?client_id=…&request_uri=…`. `endpoints.pushedAuthorizationRequest` is `undefined`, and the route absent, unless the server has the option. See [Pushed authorization requests](par.md).

### register

A JSON body (`application/json`, 16 KiB at most); success is 201 with the
RFC 7591 §3.2.1 body and `Cache-Control: no-store`. A body that is not JSON, or
not an object, is `invalid_client_metadata`; the rest comes from
[Client registration](registration.md).

## Rate limits to put in front

The package keeps no counter: it has no clock of requests, no client address and
no shared state. Two endpoints cost the server something for an anonymous
caller, and the others are guarded by the secrets they carry. Limit them in your
framework or at the proxy, per client address:

| Endpoint | Why | A starting point |
| --- | --- | --- |
| `authorize` | A `client_id` that is a metadata document URL makes the server fetch that URL (outbound, up to 3 s); the fetches are cached and shared per client id, but each new URL costs one | 30 per minute per address, and a lower bound on distinct `client_id` values per address |
| `register` | Open registration stores a client per call | 5 per hour per address with `'open'`; 20 per hour with a `redirectUris` list |
| `token` and `revoke` | Guessing a code or a refresh token (256 bits: impractical) and load. Device polling is also limited by the protocol (`slow_down`), not by a counter | 60 per minute per address |
| `deviceAuthorization` | Each call stores a request, and a public client is known by its `client_id` alone | 10 per minute per address |
| `pushedAuthorizationRequest` | Each call stores a request for `lifetimes.pushedRequest`, and a public client is known by its `client_id` alone | 10 per minute per address |

The device grant's weak point is not an endpoint here but the page where the user types the code: see [Device authorization](device.md#security).

Answer a limited request with `429` and `Retry-After`; OAuth clients treat it
as a failure and retry. Use `@softistx/redis` rate limits where you already have
Redis.

## Protect an MCP server

A resource server that accepts the tokens (an MCP server, an API) needs two
things from the specification: a metadata document that points to the
authorization server (RFC 9728), and a `WWW-Authenticate` challenge that points
to that document. `protectedResource()` builds both. It needs no
`OAuthServer`, so a resource server on another host uses it alone.

```ts
import { protectedResource } from '@softistx/janus-oauth';

const mcp = protectedResource({
	resource: 'https://api.example.com/mcp', // the same URL as in `resources`
	issuer: 'https://id.example.com',
	scopes: ['read', 'write'],
});

app.get('/.well-known/oauth-protected-resource/mcp', (c) => mcp.metadata(c.req.raw));

app.all('/mcp', async (c) => {
	const who = await oauth.authenticate(c.req.raw, { resource: mcp.resourceUrl });
	if (who === null) return mcp.challenge(); // 401, starts the flow
	if (!who.scopes.includes('write')) return mcp.insufficientScope(['write']); // 403
	return handleMcp(c, who);
});
```

| Helper | Answers |
| --- | --- |
| `metadata(request)` | The RFC 9728 document (`resource`, `authorization_servers`, `scopes_supported`, `bearer_methods_supported: ["header"]`) at `/.well-known/oauth-protected-resource` + the resource's path; 404 elsewhere |
| `challenge({ error?, scheme?, description?, scopes? })` | 401 with `WWW-Authenticate: Bearer resource_metadata="…", scope="…"`. Pass `error: 'invalid_token'` when a token was sent and is no good (`invalid_dpop_proof` and `use_dpop_nonce` with `scheme: 'DPoP'`); `description` is reduced to printable ASCII |
| `insufficientScope(scopes, scheme?)` | 403 with `WWW-Authenticate: Bearer error="insufficient_scope", scope="…", resource_metadata="…"`, so the client can ask for more |
| `dpop` | `null`, or `{ algorithms, required }` when `protectedResource({ dpop })` was given: the `DPoP algs="…"` challenge and the RFC 9728 `dpop_signing_alg_values_supported` and `dpop_bound_access_tokens_required` it announces ([DPoP](dpop.md#the-resource-side)) |
| `scopes` | The scopes the resource understands, as given and without repeats (`[]` when none); `bearerCaller` gives them to an API key that names none |
| `metadataUrl`, `resourceUrl`, `challengeHeader()` | The absolute metadata URL, the resource URL and the header value, for a framework that builds its own response |

An MCP client reads `resource_metadata` from the first 401, fetches the
document, finds the authorization server, then its metadata, registers (or
presents its metadata document URL), and runs the authorization-code flow with
the `resource` it learned.

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `metadata` answers 404 | The request path is not the well-known path of the issuer (or of the resource) | Route `endpoints.routes` / `mcp.metadataUrl` as given; keep the path prefix intact behind a proxy |
| `invalid_client` 401 with `WWW-Authenticate: Basic` on `/token` | A wrong or missing secret for a confidential client, or a secret sent by a public one | Send the right secret in a Basic header; a public client sends `client_id` in the body only ([Client authentication](client-authentication.md)) |
| `invalid_request`: "the body must be application/x-www-form-urlencoded" | A JSON body sent to `/token` or `/revoke` | Send a form body |
| `invalid_request`: "client_id is required" on `/revoke` | The client omitted it | Send `client_id` with the `token` |
| `invalid_client` 401 on `/introspect` | The caller sent no Basic header, is a public client or sent a wrong secret, or `introspection.authorize` answered `false` | Make the resource server a confidential client; see [Client authentication](client-authentication.md#introspection-requires-a-confidential-client) and [JWT access tokens](jwt.md#introspection) |
| `invalid_grant` and you cannot tell why | The body is uniform on purpose | Read it in `onError` |
| `unsupported_grant_type` for `client_credentials` | The server has no `clientCredentials: true` | Set it, and list the grant in the client's `grantTypes` ([Client credentials](client-credentials.md#the-server-option)) |
| `unsupported_grant_type` for the token exchange URN | The server has no `tokenExchange` option | Set it, and list the URN in the client's `grantTypes` ([Token exchange](token-exchange.md#turning-it-on)) |
| A native client's redirect is refused | Its URI is not a loopback IP literal, or the path differs | Register `http://127.0.0.1/callback`; see [Loopback redirect URIs](authorization.md#loopback-redirect-uris) |
