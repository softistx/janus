# Pushed authorization requests (RFC 9126)

A client **pushes** its authorization request to the server's `/par` endpoint
first, and only sends the user to `/authorize?client_id=…&request_uri=…`. The
parameters (the redirect URI, the scopes, the PKCE challenge, the `state`) then
travel over a back channel the client authenticated on, instead of through the
user's browser address bar.

Why use it:

- the request cannot be tampered with or read on the way (history, logs,
  referrers, a malicious extension);
- a long request does not hit the length limits of a URL;
- a bad request is refused **before** the user is sent anywhere, with a plain
  JSON answer to the client, not a redirect;
- you can make it mandatory for a client, or for every client, so a request
  that skips the back channel is refused.

It is off by default and needs no new store method.

## Wire it

```ts
import { createOAuthEndpoints, createOAuthServer } from '@softistx/janus-oauth';

const oauth = createOAuthServer({
	auth,
	store,
	issuer: 'https://id.example.com',
	resources: { 'https://api.example.com/mcp': { scopes: ['read', 'write'] } },
	pushedAuthorizationRequests: {}, // on; `{ required: true }` makes it mandatory
	// lifetimes: { pushedRequest: '60s' } is the default
});

const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' });
// endpoints.pushedAuthorizationRequest: POST /par, in endpoints.routes
// the metadata announces pushed_authorization_request_endpoint
```

| Option | Means |
| --- | --- |
| `pushedAuthorizationRequests: {}` | Turns the endpoint on. Unset, `oauth.pushAuthorizationRequest()` throws `invalid_request` and the route is absent |
| `pushedAuthorizationRequests: { required: true }` | Every `/authorize` request must carry a `request_uri`. The metadata then says `require_pushed_authorization_requests: true` |
| `pushedAuthorizationRequests: { required: (client) => boolean }` | The same, for the clients the function answers `true` for; `false` exempts a client. The metadata says nothing |
| `lifetimes.pushedRequest` | How long a pushed request lives, from the push to its use. Default `'60s'`; above zero and **not longer than `lifetimes.request`**, else a wiring `TypeError` |
| `endpoints.pushedAuthorizationRequest` (option of `createOAuthEndpoints`) | The path or absolute `https:` URL of the endpoint. Default `/par` under the issuer's path |

## The client's side

**1. Push.** A POST with a form body: the same parameters `/authorize` takes,
`response_type=code`, `client_id`, `redirect_uri`, `scope`, `resource`,
`state`, `code_challenge` and `code_challenge_method=S256` (and `nonce` for
OpenID Connect).

A **confidential** client authenticates in the Basic header, as at `/token`
([Client authentication](client-authentication.md)):

```bash
curl -s https://id.example.com/par \
  -u 'client-1:s3cret' \
  -d response_type=code \
  -d redirect_uri=https://office.example.com/callback \
  -d scope=read \
  -d resource=https://api.example.com/mcp \
  -d state=xyz \
  -d code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM \
  -d code_challenge_method=S256
```

A **public** client has no secret and sends `client_id` in the body, as at
`/device_authorization`:

```bash
curl -s https://id.example.com/par \
  -d client_id=client-2 \
  -d response_type=code \
  -d redirect_uri=http://127.0.0.1:8123/callback \
  -d scope=read \
  -d resource=https://api.example.com/mcp \
  -d state=xyz \
  -d code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM \
  -d code_challenge_method=S256
```

The answer is `201`, `Cache-Control: no-store`:

```json
{
	"request_uri": "urn:ietf:params:oauth:request_uri:Qk3…",
	"expires_in": 60
}
```

**2. Send the user** to the authorization endpoint with **only** `client_id` and
`request_uri`:

```
https://id.example.com/authorize?client_id=client-1&request_uri=urn%3Aietf%3Aparams%3Aoauth%3Arequest_uri%3AQk3…
```

From there the flow is the one in [Authorization](authorization.md): the
request is kept pending, the user is sent to your consent screen, the client
gets a code on its redirect URI and trades it at `/token` with its PKCE
verifier. Nothing after `/authorize` changes.

**Every other query parameter is ignored** at `/authorize` when a `request_uri`
is present (RFC 9126 §4): the pushed values stand alone. The `client_id` must be
the client that pushed the request.

## What `/par` checks

The same as `/authorize`, in the same way, against the same client:

- the client (a Basic header for a confidential client, `client_id` for a
  public one; wrong credentials are `invalid_client`, status 401);
- `redirect_uri` is one the client registered (exact match, loopback any port),
  and `state` is at most 1024 characters;
- the client may use the `authorization_code` grant, `response_type=code`;
- `resource` and `scope` (`invalid_target`, `invalid_scope`);
- a PKCE `S256` challenge; a `nonce`, when sent;
- `authorization_details`, when sent (RFC 9396), with the same checks as at
  `/authorize` (declared type, the client's `authorizationDetailsTypes`, the
  type's schema), up to 8 KiB here against 4 KiB in a URL, so push the details
  rather than put them in the query: see
  [Authorization details](authorization-details.md#the-request). The pushed
  details are what the later `/authorize?request_uri=` carries.

**An error is never redirected.** The client is talking to the server directly,
so every refusal is a JSON `400` (or `401` for `invalid_client`) with `error` and
`error_description`, and no user is involved. A `request_uri` sent **to** `/par`
is `invalid_request`: a pushed request cannot refer to another.

Both client kinds may push (a public client is identified by its `client_id`
alone): PKCE and the exact redirect URI are what bind the request to the client.
A client identified by a metadata document URL is public, so it pushes with its
URL as `client_id`, and the document is fetched and cached as it is for
`/authorize` (when `registration.metadataDocuments` is on).

## One time, and short

A `request_uri` works **once**. The first `/authorize` that names it consumes
it; a second one, an expired one, an unknown one and one pushed by another
client all fail the same way with `invalid_request_uri` ("request_uri is
unknown, already used, or lapsed"), **shown to the user, not redirected**:
nothing in the request was checked yet. The client pushes again.

The redirect URI is checked once more when the request is redeemed, against the
client as it is then: a client that removed that URI in between does not get the
request, and the pushed request is not spent.

`lifetimes.pushedRequest` is meant to be short: the push and the redirect follow
each other. Redemption keeps a normal pending request that lives
`lifetimes.request` (10 minutes by default) for the consent screen, so a user
who is slow to decide does not hit the push lifetime.

**A store failure after the consume.** Redemption consumes the pushed record and
then inserts the pending request. When the store fails between the two, the
`request_uri` is spent and the user sees an error: the client pushes again. That
is the price of a one-use value without a transaction across two writes.

## Requiring it

Either switch is enough, and a client's own flag always adds to the server's:

- **The server**: `pushedAuthorizationRequests: { required: true }`. Every
  client must push.
- **A function of the client**: `pushedAuthorizationRequests: { required: (client) => client.id !== 'legacy-app' }`
  requires it of every client but the ones it answers `false` for. It runs at
  `/authorize` once the client is known, and gets the client as `oauth.client()`
  does (never its secret hash). The metadata advertises
  `require_pushed_authorization_requests` only for `required: true`, since a
  function is no promise to every client, and `oauth.pushedAuthorizationRequests.required`
  reads `false` for it. Decide by the client's `id`, never its `name` (a registered client chooses it); the function is synchronous, answers a boolean (anything else is a `TypeError`) and must not throw, since a throwing function fails the request closed. See the README's Traps.
- **A client**: `requirePushedAuthorizationRequests: true`, in
  `oauth.createClient()`, on the record (`store.upsertClient`), or at
  registration as `require_pushed_authorization_requests` (RFC 9126 §6.2;
  [Client registration](registration.md)).

```ts
createOAuthServer({
	// ...store, keys
	pushedAuthorizationRequests: { required: (client) => client.id !== 'legacy-app' },
});
```

An `/authorize` request with no `request_uri` for such a client is refused
`invalid_request` ("pushed authorization request required: …"). The client and
its redirect URI are checked first, so the refusal is **redirected** to the
client with its `state` and `iss`, as any other `/authorize` error. A client that
requires it on a server with `pushedAuthorizationRequests` unset can never be
served: its `/authorize` refusal says "this client requires pushed authorization
requests, which this server does not offer".

**A client metadata document cannot require it**: the fetched document is the
client's own claim, and a flag in it is ignored. Set the flag on a client you
registered yourself, or make the server require it.

## Metadata

The authorization server metadata gains `pushed_authorization_request_endpoint`
when the option is set, and `require_pushed_authorization_requests: true` when
the server requires it. `@softistx/janus-oidc`'s discovery document merges the
OAuth metadata, so it announces both too.

## What the store sees

Nothing new in the port. A pushed request is an ordinary
`OAuthAuthorizationRequestRecord` kept with `insertAuthorizationRequest`, under
the id `par:` + the `sha256` hash of the secret in the `request_uri` (the
secret is never stored, as for codes and tokens), and consumed with
`consumeAuthorizationRequest`. A store must keep that id as an opaque string and
consume it once: the conformance suite checks it
([The store](store.md#pushed-authorization-requests)). `oauth.request(id)` and
`approve`/`deny` refuse an id that starts with `par:`: a pushed request is never
a pending one.

## DPoP at `/par`

With `dpop` set on the server, a `DPoP` header at `/par` binds the pushed request to the proof's key (RFC 9449 §10.1), and so the code and the tokens that follow; a `dpop_jkt` parameter does the same without a proof, and both must name the same key. The proof's `htu` is the `/par` URL. See [DPoP](dpop.md#dpop_jkt-at-authorize-and-par).

## Not covered

- **JAR** (`request=`, a signed request object) is not supported.
- **Redirect URIs registered only through PAR** (§2.4): a client's redirect
  URIs are always registered first.

## Errors

| Error | Where | Meaning |
| --- | --- | --- |
| `invalid_client` (401) | `/par` | Wrong or missing client authentication |
| `invalid_request` | `/par` | A bad parameter, a `request_uri` in the body, or the option is off |
| `invalid_target`, `invalid_scope` | `/par` | As at `/authorize` |
| `invalid_dpop_proof`, `use_dpop_nonce` | `/par` | A refused `DPoP` proof, or a `dpop_jkt` that disagrees with it ([DPoP](dpop.md)) |
| `invalid_request_uri` | `/authorize` | The `request_uri` is unknown, used, lapsed, another client's, or the option is off. Shown, not redirected |
| `invalid_request`: "pushed authorization request required" | `/authorize` | The server or the client requires PAR and no `request_uri` was sent. Redirected |

See [Troubleshooting](../troubleshooting.md) for each message.
