# Client registration

A client is known to the server before `authorize` runs. There are three ways
to make it known, and you choose which are on:

| Way | Client id | Redirect URIs come from | On by default |
| --- | --- | --- | --- |
| **You** register it: `store.upsertClient()` | any string you pick | you | always |
| **Client ID Metadata Documents** | the `https:` URL of a JSON document the client hosts | that document | no |
| **Dynamic Client Registration** (RFC 7591): `oauth.registerClient()` | minted by the server | the request, checked against your list | no (`'off'`) |

All three give public clients by default: no secret, PKCE `S256` on every flow. A
confidential client (`client_secret_basic`, [Client authentication](client-authentication.md)) is made by `oauth.createClient()` or by dynamic registration; a metadata document is always public. A
`redirect_uri` is matched exactly at `authorize` (loopback `127.0.0.1` and
`[::1]` take any port, RFC 8252 §7.3: see
[Loopback redirect URIs](authorization.md#loopback-redirect-uris)), whichever
way the client arrived.

```ts
import { createOAuthServer, OAuthError } from '@softistx/janus-oauth';

const oauth = createOAuthServer({
	auth,
	store,
	issuer: 'https://id.example.com',
	resources: { 'https://api.example.com/mcp': { scopes: ['read', 'write'] } },
	registration: {
		metadataDocuments: true,
		dynamic: {
			redirectUris: [
				'https://chat.example.com/oauth/callback', // exact
				'http://127.0.0.1/callback', // a loopback entry without a port: any port
			],
		},
	},
});
```

`oauth.registration` says what is on (`{ dynamic: 'off' | 'open' | 'restricted',
metadataDocuments: boolean }`), for the discovery document your endpoint serves
(`registration_endpoint` only when dynamic registration is on,
`client_id_metadata_document_supported` when documents are).

## Redirect URI rules

Everywhere a redirect URI is registered (documents and dynamic registration),
it is an `https:` URL, or `http:` on `localhost`, `127.0.0.1` or `[::1]` for
native clients (RFC 8252). It carries no fragment, no credentials and no
wildcard, and is at most 2048 characters. Custom schemes (`myapp://`) are
refused. `redirectUriProblem(uri)` tells why a URI is not allowed.

## Post-logout redirect URIs

A client may register `post_logout_redirect_uris` (OpenID Connect RP-Initiated
Logout 1.0 §3.1), the only addresses an end-session endpoint such as
[`@softistx/janus-oidc`'s](https://github.com/softistx/janus/blob/develop/packages/janus-oidc/docs/guide/end-session.md)
may send the browser back to. At most 10, each under the redirect URI rules
above, matched exactly. It is `postLogoutRedirectUris` on the record and on
`createClient`, `post_logout_redirect_uris` in dynamic registration (stored and
echoed; with `dynamic: { redirectUris: [...] }` the list also bounds them) and
in a client metadata document (optional). A bad entry is `invalid_client_metadata`
(`invalid_redirect_uri` is for `redirect_uris`), a `TypeError` for `createClient`.
`oauth.client(clientId)` reads a client's public facts (`OAuthClientInfo`, with
`postLogoutRedirectUris`; `null` for an unknown id).

## Back-channel logout URI

A client may register `backchannel_logout_uri` and
`backchannel_logout_session_required` (OpenID Connect Back-Channel Logout 1.0):
where [`@softistx/janus-oidc`](https://github.com/softistx/janus/blob/develop/packages/janus-oidc/docs/guide/back-channel-logout.md)
POSTs a logout token. The URI is `https:` only, absolute, with no fragment or
credentials; the flag defaults to `false` and needs a URI. It is
`backchannelLogoutUri` and `backchannelLogoutSessionRequired` on the record and
on `createClient` (a `TypeError` when bad), and `backchannel_logout_uri` and
`backchannel_logout_session_required` in dynamic registration (stored and
echoed; `invalid_client_metadata` when bad; with `dynamic: { redirectUris: [...] }`
the URI must be on the origin of one of those redirect URIs). A client metadata
document ignores both fields, so a third party cannot make the provider POST to
an address of its choice. `OAuthClientInfo` carries them when a URI is set.

`backchannelUriProblem(uri)` is the same rule, exported: it returns why a
URI cannot be a back-channel logout URI (`must be an https: URL`,
`is not an absolute URL`, `must not carry a fragment`, `must not carry
credentials`, `is too long`, `must be a string`) or `null`, so a form can check
it before it calls `createClient` or registers. The origin check of the
restricted mode is not part of it.

```ts
import { backchannelUriProblem } from '@softistx/janus-oauth';

backchannelUriProblem('https://app.example/logout'); // null
backchannelUriProblem('http://app.example/logout'); // 'must be an https: URL'
```

## Dynamic Client Registration

`registration.dynamic` is one of:

- `'off'`, the default: `registerClient()` throws `invalid_request`, and you do
  not offer the endpoint;
- `'open'`: anyone may register, with any redirect URI that follows the rules;
- `{ redirectUris: [...] }`: anyone may register, but every redirect URI must be
  one of these. Matching is exact, except that an `http:` loopback entry
  written **without a port** covers that URL on any port (a native client
  picks its port at run time). A list that holds a URI the rules refuse is a
  `TypeError` at wiring time. **This is the mode for a server that wants to
  admit known applications** (a hosted assistant's callbacks, a local tool)
  without letting a stranger register a callback of their own.

```ts
// POST /register: the JSON body, parsed.
try {
	return Response.json(await oauth.registerClient(await request.json()), { status: 201 });
} catch (error) {
	if (error instanceof OAuthError) return Response.json(error.toJSON(), { status: error.status });
	throw error;
}
```

The answer is the RFC 7591 body: `client_id`, `client_id_issued_at`,
`client_name`, `redirect_uris`, `token_endpoint_auth_method` (`"none"`, or `"client_secret_basic"` with `client_secret` and `client_secret_expires_at: 0`, shown once),
`grant_types`, `response_types`. Errors are `invalid_redirect_uri` (a redirect
URI the rules or your list refuse) and `invalid_client_metadata` (a
`token_endpoint_auth_method` other than `none` or `client_secret_basic`, a `grant_types` outside
`authorization_code`, `refresh_token` and `urn:ietf:params:oauth:grant-type:device_code` ("grant_types may only hold authorization_code, refresh_token and urn:ietf:params:oauth:grant-type:device_code"), a `response_types` other than `code`, a
`client_name` that is not short plain text). Other fields are ignored. `redirect_uris` holds 1 to 10 entries (missing or not a
list is `invalid_redirect_uri` too, unless `grant_types` holds the device URN without `authorization_code` where the server offers it: then none is needed); `client_name` is at most 100 characters
without control characters or bidirectional controls (U+202A to U+202E and
U+2066 to U+2069, which can make a consent screen read other than it is),
`'Unnamed client'` when absent; `grant_types` defaults to
`["authorization_code", "refresh_token"]`. The list is **enforced** once registered: the client may use only the grants it names (`["authorization_code"]` cannot refresh). The device URN is refused (`invalid_client_metadata`) unless the server sets `deviceAuthorization.dynamicClients: true` ([device guide](device.md#registration)). **`client_credentials` is always refused too** (`invalid_client_metadata`: "grant_types: the client_credentials grant is not offered to dynamically registered clients"; a client metadata document that holds it is refused with "grant_types: the client_credentials grant is not offered to clients known by a metadata document"): a machine client is created with `createClient()` (see below). **The token exchange URN is always refused** (`invalid_client_metadata`: "grant_types: the token exchange grant is not offered to dynamically registered clients"), and so is a client metadata document that holds it: only `createClient()` or your own store write register a client for [token exchange](token-exchange.md#turning-it-on), and only a confidential one. A `grant_types` list without `authorization_code` registers without redirect URIs only when it holds the device URN and that option is on; a list with neither (`["refresh_token"]`, `[]`) is `invalid_client_metadata` even with redirect URIs ("grant_types: a client needs authorization_code, or the device authorization grant where the server offers it"); `createClient` throws a `TypeError` for it.

`require_pushed_authorization_requests` (RFC 9126 §6.2, a boolean, default absent) makes `/authorize` refuse this client's requests unless they carry a `request_uri` pushed to `/par` ([Pushed authorization requests](par.md#requiring-it)); a non-boolean is `invalid_client_metadata`, it is stored on the client and echoed in the answer when set. The server's `pushedAuthorizationRequests` option must be on for such a client to be served. `createClient` takes it as `requirePushedAuthorizationRequests`, a boolean (a `TypeError` otherwise). A client metadata document cannot set it.

`dpop_bound_access_tokens` (RFC 9449 §5.2, a boolean, default absent) makes the token endpoint refuse this client's requests unless they carry a DPoP proof ([DPoP](dpop.md#registering-a-client-for-dpop)); a non-boolean is `invalid_client_metadata` ("dpop_bound_access_tokens must be a boolean"), and `true` on a server without the `dpop` option is `invalid_client_metadata` too ("dpop_bound_access_tokens: this server does not offer DPoP"). It is stored as `dpopBoundAccessTokens` and echoed in the answer when set. `createClient` takes `dpopBoundAccessTokens`, a boolean (a `TypeError` otherwise, and for `true` without the server option). A client metadata document cannot set it.

`registerClient()` takes a parsed body and a registration is anonymous: **rate
limit your endpoint**, and prefer the restricted mode, since every call stores
a client. Registered clients never expire and `'open'` has no cap: rate limit the endpoint and prune old clients with `oauth.deleteClient(clientId)`, which also closes their grants and tokens (`store.deleteClient` alone deletes the record and leaves the tokens open).

## Client ID Metadata Documents

A client whose `client_id` is `https://app.example/oauth/client.json` hosts, at
that URL:

```json
{
	"client_id": "https://app.example/oauth/client.json",
	"client_name": "Example app",
	"redirect_uris": ["https://app.example/callback"],
	"token_endpoint_auth_method": "none"
}
```

At `authorize`, the server fetches the document, stores the client (`source:
'metadata'`) and goes on. The consent screen shows `client_name`, or the
document's host when it has none. No redirect URI list of yours is involved:
the document names its own, so your consent screen is where the user decides.
Show the client's id (a URL) with its name.

### What the fetch refuses

The server calls a URL an anonymous caller chose, so the fetch is narrow. Each
refusal is a `ClientMetadataError` whose `reason` (the `MetadataFailure` union) is for your logs; the caller
sees `invalid_client` with the same message for all of them, so the endpoint
cannot be used to probe your network (`OAuthError.cause` holds the reason).

| Rule | `reason` |
| --- | --- |
| The `client_id` is a canonical `https:` URL with a path, no fragment, credentials, dot segments or explicit `:443`, at most 2048 characters | `invalid_client_id` |
| Optional `allowHosts`: exact names, or `*.example.com` for subdomains (an entry with a scheme, path, port or a bare `*.` is a `TypeError` when the fetcher is built) | `host_not_allowed` |
| Optional `allowPorts`: the ports a document may be served on (a URL without a port is on 443). Default: any port | `port_not_allowed` |
| The host is not a public address: written as, or resolving to, a loopback, private, link-local (cloud metadata), CGNAT, multicast, documentation or reserved address (IPv4 and IPv6, including IPv4-mapped, NAT64 and 6to4 forms), or a name kept for local use (`localhost`, `.local`, `.internal`, a single label). Every address a name resolves to must be public | `blocked_address`, `unresolvable` |
| No redirect is followed: any 3xx answer is refused | `redirect` |
| The answer is `200` with `application/json` | `status`, `content_type` |
| The body is at most 5 KB, counted in bytes, and reading stops there | `too_large` |
| The whole fetch (resolution included) takes at most 3 s, then the request is aborted | `timeout` |
| The transport itself fails: no checked address answers, the certificate is not the host's, or an injected `fetch` rejects | `network` |
| The document is a JSON object whose `client_id` is exactly its URL, with 1 to 20 redirect URIs that follow the rules, no `token_endpoint_auth_method` but `none`, and a `client_name` that is short text | `invalid_json`, `client_id_mismatch`, `invalid_document` |

Tune the fetch with `metadataDocuments: { allowHosts, allowPorts, timeoutMs,
maxBytes, defaultTtl, maxTtl, fetch, resolve }`.

### Caching

The stored client is reused until its `expiresAt`, computed from the response:
`Cache-Control: max-age` (less `Age`), else `Expires` (from `Date`), else
`defaultTtl` (`'1h'`), never more than `maxTtl` (`'24h'`). `no-store`,
`no-cache` and `max-age=0` mean the document is fetched at every `authorize`.
Only `authorize` fetches: the consent screen and the token endpoint read the
stored record, so a document that changes mid-flow cannot change the flow.
When a refetch fails, the stale client is **not** served: a client that
withdrew a redirect URI is not kept alive by an outage, and the user retries.
Concurrent `authorize` calls for the same client share one fetch. A failure is
not cached, and `no-store` documents are fetched every time: **rate limit
your `authorize` route**, since each call with a new URL `client_id` makes an
outbound request (3 s and 5 KB at most). A `client_id` is compared as written,
so `https://EXAMPLE.com/x` and `https://example.com/x` are two clients, and a
non-default port is allowed unless `allowPorts` says otherwise.

### The connection goes to a checked address

The check resolves the host name once, and the default transport connects to
one of the addresses that passed (each in turn until one answers; `timeoutMs` covers every attempt together, not each one). The host
name is kept for SNI, certificate validation and the `Host` header, and the
name is never resolved a second time: a host that answers a public address to
the check and a private one afterwards (DNS rebinding) is not reached. The
default transport is `node:https`, so it works on Bun and Node and does not go
through the global `fetch` (a `fetch` you stubbed globally no longer sees it;
inject `fetch` instead).

A `fetch` you inject is handed those addresses as a third argument,
`checked.addresses` (the type is `CheckedAddresses`), and must connect to one
of them: calling `fetch(url)` resolves the name again and reopens the window.

```ts
import type { CheckedAddresses } from '@softistx/janus-oauth';

registration: {
	metadataDocuments: {
		// Your own client, pinned: connect to checked.addresses[0], with the
		// URL's host name for SNI, the certificate and Host.
		fetch: (url: string, init: RequestInit, checked: CheckedAddresses) =>
			myPinnedRequest(url, init, checked.addresses),
	},
},
```

With `resolve: false` no name is resolved, `checked.addresses` is empty for a
host name, and the default transport falls back to the global `fetch`: use it
only with an injected transport that refuses private addresses itself, or
behind an egress proxy that does. An address written in the URL is always
checked, whatever `resolve` is.

### Ports

A `client_id` may name any port, so an anonymous caller chooses the port the
server connects to (on a public address only). Keep the fetch to the standard
HTTPS port, or to the few you expect, with `allowPorts`:

```ts
registration: {
	metadataDocuments: { allowPorts: [443] }, // a URL without a port is on 443
},
```

A port outside the list is refused before anything is resolved
(`port_not_allowed`). The default allows any port, as before; an entry that is
not an integer from 1 to 65535 is a wiring `TypeError`.

### Testing

Inject both, so no spec touches the network:

```ts
const url = 'https://app.example/oauth/client.json';
const callback = 'https://app.example/callback';
// `fetch` receives (url: string, init: RequestInit, checked: CheckedAddresses).
registration: {
	metadataDocuments: {
		resolve: async () => ['93.184.216.34'],
		fetch: async () => Response.json({ client_id: url, redirect_uris: [callback] }),
	},
},
```

The fetcher by itself, and the address check:

```ts
import { createClientMetadataFetcher, isPublicAddress, redirectUriAllowed, isMetadataClientId } from '@softistx/janus-oauth';

const fetchClient = createClientMetadataFetcher({ allowHosts: ['*.example.com'] });
const client = await fetchClient(url, new Date()); // OAuthClientRecord, or throws ClientMetadataError

isPublicAddress('93.184.216.34'); // true
isPublicAddress('::ffff:10.0.0.1'); // false
isMetadataClientId(url); // true: a canonical https URL with a path
redirectUriAllowed('http://127.0.0.1:5000/callback', ['http://127.0.0.1/callback']); // true
```

### A guarded `fetch` for other outbound calls

`createGuardedFetch()` is the same address check as a metadata fetch, as a plain
`fetch`: for any call to a URL a third party chose (a webhook, a logout URI).
It requires `https:`, resolves the host once, refuses the name when any address
is private, loopback or link-local, and connects only to the addresses it
checked. A refusal is a `ClientMetadataError` (`unresolvable`,
`blocked_address`, `invalid_document`, or `host_not_allowed` and
`port_not_allowed` with the options below; an `allowHosts` entry that is empty, or has a scheme, path, port or a bare `*.`, is a `TypeError` when the guard is built). It rejects with the signal's reason
if `init.signal` aborts during the lookup. The default transport sends a string,
bytes or `URLSearchParams` body; a Blob, a stream or `FormData` is a `TypeError`.

```ts
import { createGuardedFetch } from '@softistx/janus-oauth';

const guarded = createGuardedFetch({
	allowHosts: ['*.example.com'], // optional: only these names (an exact name or *.suffix)
	allowPorts: [443, 8443], // optional: only these ports (1 to 65535)
});
await guarded('https://client.example.com/hook', {
	method: 'POST',
	body: new URLSearchParams([['event', 'logout']]),
});
```

## Authorization details types

`oauth.createClient()` takes `authorizationDetailsTypes`, the types of
[authorization details](authorization-details.md) (RFC 9396) the client may use.
It is an opt-in: absent or `[]` means none, and nothing is implied from what a
resource declares.

```ts
await oauth.createClient({
	name: 'Bank app',
	redirectUris: ['https://app.example.com/callback'],
	authorizationDetailsTypes: ['payment'],
});
```

Each type must be declared by a resource (`resources[url].authorizationDetails`),
else a `TypeError`; so is a list that is not strings. Repeats are dropped, and an
empty list is stored as no field. The record keeps it as `authorizationDetailsTypes`.
Dynamic registration and metadata documents cannot set it: `authorization_details_types`
in a registration request is `invalid_client_metadata` ("authorization_details_types is not offered
to dynamically registered clients"), and in a metadata document the document is refused
("authorization_details_types is not offered to clients known by a metadata document").
Every flow reads it: a detail whose type is not listed is `invalid_authorization_details`.

## Troubleshooting

| You see | Why | Fix |
| --- | --- | --- |
| `invalid_request`, "dynamic client registration is not offered" | `registration.dynamic` is `'off'` (the default) | Set `'open'` or `{ redirectUris }`, or do not serve the endpoint |
| `invalid_client`, "the client metadata document could not be fetched or is not valid" | The document fetch was refused; the message is the same for every cause | Read `error.cause.reason` (a `ClientMetadataError`) in your logs |
| `invalid_redirect_uri` | A redirect URI breaks the rules, or is outside your `redirectUris` list | Register an `https:` or loopback URI from the list |
| `invalid_client_metadata` | An auth method other than `none` or `client_secret_basic`, other grant or response types, or a bad `client_name` | Send a supported auth method and valid metadata |
| `TypeError` at wiring, `redirectUris` | An empty list, or an entry the rules refuse | List at least one allowed URI; use `'off'` to refuse registration |

## A client for the client credentials grant

`createClient()` registers a machine client: confidential, listing `CLIENT_CREDENTIALS_GRANT`, on a server with `clientCredentials: true`.

```ts
import { CLIENT_CREDENTIALS_GRANT } from '@softistx/janus-oauth';

const { client, clientSecret } = await oauth.createClient({
	name: 'Nightly sync',
	redirectUris: [],
	tokenEndpointAuthMethod: 'client_secret_basic',
	grantTypes: [CLIENT_CREDENTIALS_GRANT],
	allowedScopes: ['read', 'write'], // the most it may ask for
	defaultScopes: ['read'], // what a request with no scope gets: within allowedScopes
});
```

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `allowedScopes` | `string[]` | none | Non-empty strings with no space, deduplicated; only with the grant listed |
| `defaultScopes` | `string[]` | none | Within `allowedScopes`; only with the grant listed |

Each mistake is a `TypeError` (messages in [Troubleshooting](../troubleshooting.md#typeerror-client-credentials-wiring)). The page for the grant is [Client credentials](client-credentials.md).
