# DPoP: sender-constrained tokens (RFC 9449)

A bearer token works for whoever holds it. With DPoP the client holds a key pair, proves possession of the private key on every request with a short signed JWT (a *proof*), and the server binds the access token (and, for a public client, the refresh token) to that key's thumbprint (`jkt`). A stolen token is useless without the key. This page covers turning it on, the token and pushed-request endpoints, the resource side, and the errors.

DPoP is off until you set `dpop`. A server without it ignores the `DPoP` header and the `dpop_jkt` parameter and issues the bearer tokens it always did.

## The smallest setup

```ts
import {
	createMemoryDPoPReplayCache,
	createMemoryOAuthStore,
	createOAuthServer,
} from '@softistx/janus-oauth';

const oauth = createOAuthServer({
	auth, // your janus() instance
	store: createMemoryOAuthStore(), // tests only: use @softistx/janus-oauth-mongo in production
	issuer: 'https://id.example.com',
	resources: { 'https://api.example.com/mcp': { scopes: ['read'] } },
	dpop: { replay: createMemoryDPoPReplayCache() }, // one instance: see "Replay cache or nonce"
});
```

A client that sends a `DPoP` proof with its token request now gets `token_type: "DPoP"`; one that does not still gets `Bearer`, unless you make DPoP [required](#requiring-dpop). The metadata document (RFC 8414) advertises `dpop_signing_alg_values_supported`, and `oauth.dpop` reads `false` or `{ required, algorithms }`.

### The options

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `algorithms` | `readonly DPoPAlgorithm[]` | `['ES256', 'EdDSA']` | The proof algorithms accepted, from `'ES256' \| 'ES384' \| 'EdDSA' \| 'PS256'`. A proof signed with another is `invalid_dpop_proof`. An empty or unknown list is a `TypeError`. |
| `proofLifetime` | `Duration` | `'60s'` | How old a proof's `iat` may be. 5 seconds of clock skew are allowed either way, so a proof lives at most `proofLifetime + 5 s`. |
| `required` | `boolean \| (client: OAuthClientInfo) => boolean` | `false` | Every token request must carry a proof, or the ones of the clients the function answers `true` for. See [Requiring DPoP](#requiring-dpop). |
| `nonce` | `{ secret: string }` | off | Turns on stateless server nonces. See [Replay cache or nonce](#replay-cache-or-nonce). |
| `replay` | `DPoPReplayCache` | none | Where spent proofs are remembered. **Required unless `nonce` is set.** |

```ts
import type { DPoPAlgorithm, OAuthDPoPOptions } from '@softistx/janus-oauth';

const algorithms: readonly DPoPAlgorithm[] = ['ES256', 'EdDSA'];
const dpop: OAuthDPoPOptions = { algorithms, proofLifetime: '60s', required: false, replay };
```

A `PS256` proof needs an RSA key of at least 2048 bits. A smaller key is refused by the JOSE library as an ordinary bad signature (`the proof is not valid or its signature does not verify`), with no message about the key size; the package adds no check of its own. The default list leaves `PS256` out.

## Replay cache or nonce

A proof is a signed statement that could be captured in transit and sent again. Two defences, and the server needs at least one:

- **A replay cache** remembers each proof's `jti` until the proof can no longer verify; a second use is `invalid_dpop_proof` ("the proof was already used"). It is a port, `DPoPReplayCache { spend(key, expiresAt): Promise<boolean> }`: `true` for the first use, `false` for a replay, a `StoreFailure` for an outage (never `true`, which would accept a replay, and never `false`, which would refuse a good proof). The key is `replayKey(jkt, jti)`: `base64url(sha256(jkt:jti))`, a fixed size whatever the `jti`.
- **Nonces** make the server hand out a value the proof must carry (RFC 9449 §8). They are stateless: `base64url(HMAC-SHA256(secret, issuer|window))`, with a 5-minute window; the current and the previous window are accepted, so a nonce lives between 5 and 10 minutes, and every instance with the same `secret` agrees. Nothing is stored.

```ts
const oauth = createOAuthServer({
	auth, store, issuer, resources,
	dpop: {
		nonce: { secret: process.env['DPOP_NONCE_SECRET'] ?? '' }, // shared by every instance; never empty
		replay, // optional once nonces are on, recommended
	},
});
```

With `nonce` set, a proof with no nonce, or a stale one, is refused with `use_dpop_nonce` and a `DPoP-Nonce` header carrying the current value; the client retries with a new proof that names it ([the retry](#the-use_dpop_nonce-retry)).

**`dpop` with neither is a `TypeError`**, thrown by `createOAuthServer()`:

```
createOAuthServer: dpop needs dpop.replay (createMemoryDPoPReplayCache() for a single instance, or the Mongo cache of janus-oauth-mongo) unless dpop.nonce is set
```

**Nonce-only mode lets a proof be replayed inside its freshness window.** A nonce is not single-use: until the proof's `iat` is `proofLifetime + 5 s` old, or its nonce falls out of the two accepted windows (whichever comes first), a captured proof verifies again. That is a short window, not none. Pass a `replay` cache beside `nonce` to close it; with a cache alone, a proof is single-use but a client can pre-compute proofs. The two together are the strict setup.

| Cache | When | Where |
| --- | --- | --- |
| `createMemoryDPoPReplayCache(clock?)` | A single instance, and specs. Several instances behind a load balancer would each accept a proof once | `@softistx/janus-oauth` |
| `createMongoDPoPReplayCache(db)` | Production with MongoDB; [see below](#the-mongodb-replay-cache) | `@softistx/janus-oauth-mongo` |
| your own | Redis or another shared store: implement `spend` atomically | the port above, tested with [`describeDPoPReplayCaches`](#testing-a-replay-cache) |

## Registering a client for DPoP

A client is bound by what it sends. To make a client *always* use DPoP, flag it:

```ts
const created = await oauth.createClient({
	name: 'Back office',
	redirectUris: ['https://office.example.com/callback'],
	tokenEndpointAuthMethod: 'client_secret_basic',
	dpopBoundAccessTokens: true, // its token requests must carry a proof
});
```

The same field is the RFC 9449 §5.2 client metadata `dpop_bound_access_tokens`, accepted at [dynamic registration](registration.md#dynamic-client-registration) (a client metadata document does not carry it), and stored as `dpopBoundAccessTokens` on the client record.

| Where | A server with `dpop` | A server without it |
| --- | --- | --- |
| `oauth.createClient({ dpopBoundAccessTokens: true })` | stored | `TypeError`: `createClient: dpopBoundAccessTokens needs the server to offer DPoP (the dpop option of createOAuthServer)` |
| `POST /register` with `dpop_bound_access_tokens: true` | stored, echoed in the answer | `invalid_client_metadata`: `dpop_bound_access_tokens: this server does not offer DPoP` |
| A stored client with the flag, at the token endpoint | its requests need a proof | `TypeError`: `createOAuthServer: a client requires DPoP-bound access tokens (dpopBoundAccessTokens), but the server has no dpop option` |

`false` is accepted anywhere and means "not required". A value that is not a boolean is a `TypeError` at `createClient` (`createClient: dpopBoundAccessTokens must be a boolean`) and `invalid_client_metadata` at registration (`dpop_bound_access_tokens must be a boolean`).

### Requiring DPoP

`dpop: { required: true }` refuses every token request (code, refresh and device grants) that carries no proof, for every client. A client's `dpopBoundAccessTokens` does the same for that client alone. The refusal comes before anything is consumed, so a code is not spent and a refresh token is not rotated:

```
invalid_dpop_proof: this server requires DPoP-bound access tokens: send a DPoP proof
invalid_dpop_proof: this client requires DPoP-bound access tokens: send a DPoP proof
```

To keep one client on the plain flow, pass a function. It requires a proof of every client but the ones it answers `false` for. It runs once the client is known, on the code, refresh, device, client credentials and token exchange grants, and gets the client as `oauth.client()` does. A client's own `dpopBoundAccessTokens: true` still requires a proof whatever the function says, and a request whose client is unknown stays required. `oauth.dpop.required` reads `true` only for `required: true`. Decide by the client's `id`, never its `name` (a registered client chooses it); the function is synchronous, answers a boolean (anything else is a `TypeError`) and must not throw, since a throwing function fails the request closed. See the README's Traps.

```ts
createOAuthServer({
	// ...store, keys
	dpop: { replay, required: (client) => client.id !== 'cli-tool' },
});
```

## A client's side, with `jose`

A proof is a JWT with `typ: dpop+jwt`, the public key in the header's `jwk`, and the claims `htm` (the HTTP method), `htu` (the URL, without query or fragment), `jti` (unique), `iat`, plus `ath` (the access token's hash) at a resource and `nonce` when the server asked. This helper is all a test or a CLI needs; use any JOSE library.

```ts
import { createHash } from 'node:crypto';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { jwkThumbprint } from '@softistx/janus-oauth';

const { privateKey, publicKey } = await generateKeyPair('ES256');
const jwk = await exportJWK(publicKey);
const jkt = await jwkThumbprint(jwk); // the key's RFC 7638 thumbprint, the `dpop_jkt`

async function dpopProof(
	method: string,
	url: string,
	extra: { readonly accessToken?: string; readonly nonce?: string } = {},
): Promise<string> {
	return new SignJWT({
		htm: method,
		htu: url,
		jti: crypto.randomUUID(),
		...(extra.accessToken === undefined
			? {}
			: { ath: createHash('sha256').update(extra.accessToken).digest('base64url') }),
		...(extra.nonce === undefined ? {} : { nonce: extra.nonce }),
	})
		.setProtectedHeader({ typ: 'dpop+jwt', alg: 'ES256', jwk })
		.setIssuedAt()
		.sign(privateKey);
}
```

### The token endpoint

Send the proof in the `DPoP` header of `POST /token` with `htu` the endpoint's public URL (the metadata's `token_endpoint`). The answer carries `token_type: "DPoP"`:

```ts
const response = await fetch('https://id.example.com/token', {
	method: 'POST',
	headers: {
		'content-type': 'application/x-www-form-urlencoded',
		dpop: await dpopProof('POST', 'https://id.example.com/token'),
	},
	body: new URLSearchParams({
		grant_type: 'authorization_code',
		client_id: 'client-1',
		code,
		code_verifier: verifier,
		redirect_uri: 'https://app.example.com/callback',
		resource: 'https://api.example.com/mcp',
	}),
});
const tokens = await response.json(); // { access_token, token_type: 'DPoP', expires_in, refresh_token?, scope }
```

What the server does with it, in order, before anything is consumed:

1. exactly one `DPoP` header (several arrive comma-joined and are `invalid_dpop_proof`: "the request has more than one DPoP proof");
2. the proof verifies (see [the refusals](#what-a-proof-is-checked-for)) and its `jti` is spent;
3. the access token is stored with `jkt` (and the refresh token of a public client, see [refresh](#refresh-tokens)); a JWT access token carries `cnf: { jkt }`; the answer says `token_type: 'DPoP'`.

The `htu` is compared with the endpoint's public URL (issuer plus the `endpoints` path), without query or fragment. Behind a proxy, set `issuer` (and `endpoints`) to the public origin, never the internal one.

Calling the methods directly takes the same data as a trailing argument, a `DPoPRequest`:

```ts
import type { DPoPRequest } from '@softistx/janus-oauth';

const dpop: DPoPRequest = {
	proof: request.headers.get('dpop'), // string | null
	method: 'POST',
	url: 'https://id.example.com/token', // the public URL
};
const tokens = await oauth.exchange(params, credentials, dpop);
// also exchangeCode, exchangeRefreshToken, exchangeDeviceCode and pushAuthorizationRequest
```

### `dpop_jkt` at `/authorize` and `/par`

A client that cannot send a proof at the front channel announces its key instead: `dpop_jkt` is the base64url SHA-256 thumbprint of the public key (43 characters). The code then belongs to that key: at the token endpoint the proof's key must equal it, else `invalid_dpop_proof` ("the proof is not from the key the authorization request announced"), and the code is spent anyway.

```ts
const url = new URL('https://id.example.com/authorize');
url.searchParams.set('client_id', 'client-1');
url.searchParams.set('dpop_jkt', jkt); // from the helper above
// ...the other authorization parameters
```

A malformed value is `invalid_request`: "dpop_jkt must be the base64url SHA-256 thumbprint of a JWK (43 characters)". A server without `dpop` ignores the parameter.

At the [pushed authorization request endpoint](par.md) the `DPoP` header itself binds the request (RFC 9449 §10.1): the proof's key becomes the `dpop_jkt`. A `dpop_jkt` parameter beside a proof must name the same key, else `invalid_dpop_proof` ("dpop_jkt does not match the key of the DPoP proof"). `htu` there is the `/par` URL.

### Refresh tokens

| Client | The refresh token | A refresh request |
| --- | --- | --- |
| **Public** (no secret) | Bound to the key of the code exchange (`jkt` on the record); every successor inherits it | Needs a proof from the same key. The new access token is bound to it |
| **Confidential** | Not bound: its credentials already protect it (RFC 9449 §5) | A proof is optional (or required, see [Requiring DPoP](#requiring-dpop)); the new access token is bound to the key of **that call's** proof, so the key may change |

A public client whose `grantTypes` leaves out `refresh_token` gets a DPoP-bound access token and no refresh token at all (nothing to bind, no `refresh_token` in the answer); it signs in again when the access token lapses.

A bound refresh token presented with no proof is `invalid_grant` and nothing rotates; the HTTP answer keeps the uniform `invalid_grant` description, and `onError` sees "the refresh token is bound to a DPoP key". A proof from another key is `invalid_dpop_proof`: "the proof is not from the key the refresh token is bound to".

**An unbound refresh token stays unbound.** A public client that holds a refresh token issued before you turned DPoP on, and refreshes with a proof, gets a DPoP-bound access token, but the new refresh token is still unbound. This departs from the MUST of RFC 9449 §5 (a public client's refresh token is bound to the proof's key): binding it on the first proof would let whoever holds an old token choose the key. The client moves to a bound refresh token by signing in again.

## What a proof is checked for

Each refusal is `invalid_dpop_proof` (status 400 at the token and pushed-request endpoints) with one of these descriptions:

| Description | The proof... |
| --- | --- |
| `the proof is too long` / `the proof jti is too long` | is over 4096 characters, or its `jti` over 256 |
| `the proof is not a JWT` | cannot be decoded |
| `typ must be dpop+jwt` | has another `typ` header |
| `the proof algorithm is not allowed` | is signed with an algorithm outside `dpop.algorithms` |
| `the proof header has no jwk` | has no public key |
| `the proof jwk holds a private key` | carries `d`, `p`, `q`, `dp`, `dq`, `qi`, `k` or `oth` |
| `the proof is not valid or its signature does not verify` | does not verify against its own `jwk` |
| `htm does not match` / `htu does not match` | names another method or URL |
| `the proof has no jti` / `the proof has no iat` | lacks the claim |
| `the proof is too old` / `the proof is from the future` | has an `iat` outside `proofLifetime` and 5 s of skew |
| `ath does not match the access token` | at a resource: its `ath` is not the token's hash |
| `ath is only for a request with an access token` | at the token or `/par` endpoint: carries an `ath` |
| `the proof was already used` | has a `jti` the replay cache has spent |

**An `ath` at the token endpoint is refused on purpose.** RFC 9449 does not forbid it, but a proof for the token endpoint names no access token, so a client that sends one is confused about which request it signs. It is stricter than the RFC.

### The `use_dpop_nonce` retry

With `nonce` on, a proof without the current nonce is `use_dpop_nonce`: status 400 and a `DPoP-Nonce` header. The client signs a new proof with the `nonce` claim and retries once:

```ts
async function postToken(body: URLSearchParams, nonce?: string): Promise<Response> {
	const url = 'https://id.example.com/token';
	const response = await fetch(url, {
		method: 'POST',
		headers: {
			'content-type': 'application/x-www-form-urlencoded',
			dpop: await dpopProof('POST', url, nonce === undefined ? {} : { nonce }),
		},
		body,
	});
	const next = response.headers.get('dpop-nonce');
	if (response.status === 400 && next !== null && nonce === undefined) {
		return postToken(body, next); // the proof is new: a new jti, the nonce inside
	}
	return response;
}
```

**The server sends `DPoP-Nonce` only on errors.** RFC 9449 lets a server also send it on success; this one does not, so a client learns the next nonce from the next `use_dpop_nonce`. In code, the error is `UseDPoPNonceError` (an `OAuthError` with `code: 'use_dpop_nonce'` and the `nonce` to send), which the endpoints turn into the header; `onError` sees it.

## The resource side

An API that accepts the tokens reads `Authorization: DPoP <token>` and the `DPoP` proof of the same request. `oauth.authenticateRequest()` answers the principal, or the refusal to challenge with:

```ts
import { protectedResource } from '@softistx/janus-oauth';

const mcp = protectedResource({
	resource: 'https://api.example.com/mcp',
	issuer: 'https://id.example.com',
	scopes: ['read', 'write'],
	dpop: { algorithms: ['ES256', 'EdDSA'], required: false },
});

export async function handleApi(request: Request): Promise<Response> {
	const result = await oauth.authenticateRequest(request, { resource: mcp.resourceUrl });
	if ('refused' in result) {
		const { scheme, error, description, nonce } = result.refused;
		// `invalid_request` means no credentials: the bare challenge starts the flow.
		const challenge = mcp.challenge(
			error === 'invalid_request'
				? { scheme }
				: { scheme, error: error as 'invalid_token' | 'invalid_dpop_proof' | 'use_dpop_nonce', description },
		);
		if (nonce !== undefined) challenge.headers.set('dpop-nonce', nonce);
		return challenge; // 401
	}
	const principal = result.ok; // principal.jkt: the key, or null for a bearer token
	if (!principal.scopes.includes('write')) {
		return mcp.insufficientScope(['write'], principal.jkt === null ? 'Bearer' : 'DPoP'); // 403
	}
	return Response.json({ user: principal.userId });
}
```

| Call | Answers |
| --- | --- |
| `oauth.authenticateRequest(request, { resource })` | `{ ok: principal }` or `{ refused: { scheme, error, description?, nonce? } }` |
| `oauth.authenticate(request, { resource })` | the principal, or `null` for any refusal (no reason, no challenge) |
| `bearerCaller({ accounts, oauth, resource: mcp })` | the same, with API keys too, as a ready 401 / 503 `Response`; see below |

The rules `authenticateRequest` applies:

| The request | Answer |
| --- | --- |
| No credentials | `{ scheme: 'Bearer', error: 'invalid_request' }` |
| An unknown, lapsed, revoked or other-resource token | `invalid_token` |
| An unbound token as `Authorization: Bearer` | the principal, `jkt: null` |
| A **bound** token sent as `Bearer`, or an unbound one sent as `DPoP` | `invalid_token`, scheme `DPoP` |
| A bound token as `DPoP`, with a proof that is missing, several, wrong (`ath`, `htm`, `htu`, `iat`, signature, replay) | `invalid_dpop_proof`, scheme `DPoP`, with a `description` naming the failed check (see below) |
| The proof lacks the current nonce | `use_dpop_nonce`, scheme `DPoP`, `nonce` set |
| A proof from another key than the token's | `invalid_token`, scheme `DPoP` |
| A store outage | **rejects**: answer 503, never 401 |

**The description of a refused proof.** An `invalid_dpop_proof` refusal carries `description`, the one the token endpoint gives for the same check (the [table above](#what-a-proof-is-checked-for): `htm does not match`, `htu does not match`, `ath does not match the access token`, `the proof is too old`, `the proof was already used`, …), plus three that only a resource answers: `the request has no DPoP proof`, `the request has more than one DPoP proof` and `the request has no method or URL to check the proof against`. `bearerCaller` and `challenge({ error, description })` put it in the challenge as `error_description` (`DPoP error="invalid_dpop_proof", error_description="htm does not match", algs="…"`), so a client sees which check failed. It names the check only, never the proof, the token, a URL or a key. The other refusals carry none.

Calling it with a `Request` is enough; with anything else, pass `{ headers, method, url }`. **Behind a proxy pass the public `url`**: the proof's `htu` is compared with the URL as given, minus query and fragment, so the internal `http://localhost:8080/mcp` never matches.

```ts
const result = await oauth.authenticateRequest(
	{ headers: request.headers, method: request.method, url: 'https://api.example.com/mcp' },
	{ resource: mcp.resourceUrl },
);
```

A resource server without the `dpop` option on its `oauth` server refuses a bound token (a `Bearer`-only resource cannot verify a proof): `invalid_token`.

### The challenges

`protectedResource({ dpop })` sets what the resource announces; both fields are **advisory**. The check itself runs on the authorization server's `dpop.algorithms`, so keep the two lists equal.

| `dpop` | The 401 `WWW-Authenticate` | The metadata (RFC 9728) |
| --- | --- | --- |
| unset | `Bearer resource_metadata="…", scope="…"` | unchanged |
| `{ algorithms }` | `Bearer …, DPoP algs="ES256 EdDSA"` for a first challenge; `DPoP error="…", algs="…", …` after a refusal | `dpop_signing_alg_values_supported`, `dpop_bound_access_tokens_required: false` |
| `{ algorithms, required: true }` | `DPoP algs="…", resource_metadata="…", scope="…"` | `dpop_bound_access_tokens_required: true` |

`mcp.dpop` is `null` or `{ algorithms, required }`. `required` here makes the *challenge* DPoP-only and nothing more: `protectedResource` itself refuses no request, it only shapes the challenge and the metadata. Where the refusal happens depends on the caller:

- [`bearerCaller`](#bearercaller) refuses an unbound bearer token when `resource.dpop.required` is set (`DPoP error="invalid_token"`); API keys still pass.
- A caller of `oauth.authenticate` / `oauth.authenticateRequest` must check `principal.jkt !== null` itself.
- Tokens issued before `required` was set stay valid, unbound, until they lapse; to stop issuing them, require DPoP at the token endpoint ([Requiring DPoP](#requiring-dpop)).

An empty or unknown `algorithms` is a `TypeError` (`protectedResource: dpop.algorithms must not be empty`, `… has an unknown algorithm "<alg>"`).

`mcp.challenge({ scheme: 'DPoP', error: 'use_dpop_nonce' })` is the 401 that asks for a nonce; add the `DPoP-Nonce` header as above.

### `bearerCaller`

`bearerCaller()` takes the DPoP scheme with no change to your route; its `oauth` is now `Pick<OAuthServer, 'authenticateRequest'>` and its `resource` a `Pick` that gains `dpop`:

```ts
import { bearerCaller, protectedResource } from '@softistx/janus-oauth';

const mcp = protectedResource({
	resource: 'https://api.example.com/mcp',
	issuer: 'https://id.example.com',
	scopes: ['read'],
	dpop: { algorithms: ['ES256', 'EdDSA'] },
});
const callerOf = bearerCaller({ accounts: auth, oauth, resource: mcp });

export async function handleMcp(request: Request): Promise<Response> {
	const caller = await callerOf(request);
	if (caller instanceof Response) return caller; // 401 with its challenge and DPoP-Nonce, or 503
	return Response.json({ kind: caller.kind, user: caller.userId });
}
```

A refused DPoP token answers 401 `{ error, message }` with a `DPoP algs="…"` challenge and, for `use_dpop_nonce`, the `DPoP-Nonce` header. It passes `request.url` as the proof's `htu`: behind a proxy, rebuild the `Request` with the public URL first.

### The client credentials grant

The [client credentials grant](client-credentials.md) takes the proof like the code grant. A client with `dpopBoundAccessTokens: true`, or a server with `dpop: { required: true }`, is refused without one (`invalid_dpop_proof`: `this client requires DPoP-bound access tokens: send a DPoP proof`); with one the token is `token_type: 'DPoP'` and introspection answers `cnf.jkt`. There is no refresh token, so no refresh rule.

## Introspection and userinfo

`oauth.introspect()` and the `/introspect` endpoint answer a bound token with `token_type: 'DPoP'` and `cnf`:

```json
{ "active": true, "scope": "read", "client_id": "client-1", "token_type": "DPoP", "cnf": { "jkt": "0ZcOCORZNYy-DWpqq30jZyJGHTN0d2HglBV3uiguA4I" }, "exp": 1767225600, "sub": "user-1", "aud": "https://api.example.com/mcp", "iss": "https://id.example.com" }
```

A resource server that introspects, or verifies a JWT access token offline, checks the proof itself: an offline verification sees `cnf.jkt` in the token (a reserved claim, `accessTokens.claims` may not set it) but verifies no proof. Prefer `authenticateRequest` where the server is in reach.

[`@softistx/janus-oidc`](https://github.com/softistx/janus/blob/develop/packages/janus-oidc/README.md)'s userinfo endpoint accepts `Authorization: DPoP` and answers refusals as the resource side does: `WWW-Authenticate: DPoP realm="userinfo", error="invalid_dpop_proof", algs="ES256 EdDSA"`, and `DPoP-Nonce` for `use_dpop_nonce`.

## The MongoDB replay cache

`@softistx/janus-oauth-mongo` stores spent proofs in a TTL collection, `oauthDpopReplay`, which `syncMongoOAuth(db)` creates:

```ts
import { createMongoDPoPReplayCache, createMongoOAuth, syncMongoOAuth } from '@softistx/janus-oauth-mongo';
import { createOAuthServer } from '@softistx/janus-oauth';

await syncMongoOAuth(db); // the deployment step: collections, validators, indexes
const oauth = createOAuthServer({
	auth,
	store: createMongoOAuth(db),
	issuer: 'https://id.example.com',
	resources: { 'https://api.example.com/mcp': { scopes: ['read'] } },
	dpop: { replay: createMongoDPoPReplayCache(db) },
});
```

`spend` is one atomic upsert on the unique `_id`, so of several simultaneous requests exactly one wins. **Run the sync before the first bound token**: four validators change (`oauthClients.dpopBoundAccessTokens`, `dpopJkt` on `oauthRequests` and `oauthCodes`, `jkt` on both token collections), and a database whose validators were not updated rejects the new fields. See the [wiring guide](https://github.com/softistx/janus/blob/develop/packages/janus-oauth-mongo/docs/guide/wiring.md).

## For an adapter

A store keeps four new optional fields: `jkt` on an access token and on a refresh token, `dpopJkt` on a pending request and a code, `dpopBoundAccessTokens` on a client. Absent stays absent, never `null`. After storing a bound token, the server reads it back: a store that dropped `jkt` would later accept the token as a bearer token, so it throws a `TypeError` naming the store. The [store guide](store.md#dpop-fields) has the detail.

### Testing a replay cache

```ts
import { describe, it } from 'bun:test';
import { describeDPoPReplayCaches, referenceDPoPReplayHarness } from '@softistx/janus-oauth/conformance';

describeDPoPReplayCaches({
	name: 'the reference cache',
	harness: referenceDPoPReplayHarness(),
	runner: { describe, it },
});
```

Pass your own `harness` (`open()` answers `{ cache, now, advance, close?, faults? }`); with `faults` the suite checks that an outage is a `StoreFailure`.

## Errors at a glance

| Error | Where | Meaning |
| --- | --- | --- |
| `invalid_dpop_proof` (400) | `/token`, `/par` | A proof refused, a required proof missing, or the wrong key. [Table above](#what-a-proof-is-checked-for) |
| `use_dpop_nonce` (400, `DPoP-Nonce`) | `/token`, `/par` | Retry with a proof that carries the nonce |
| `invalid_grant` | `/token` | A bound refresh token with no proof |
| `invalid_request` | `/authorize`, `/par` | A malformed `dpop_jkt` |
| `invalid_client_metadata` | `/register` | `dpop_bound_access_tokens` not a boolean, or the server offers no DPoP |
| 401 `DPoP error="…"` | a resource | `invalid_token`, `invalid_dpop_proof` or `use_dpop_nonce` |
| `TypeError` | wiring | See [troubleshooting](../troubleshooting.md#dpop) |

See [Troubleshooting](../troubleshooting.md#dpop) for each message.
