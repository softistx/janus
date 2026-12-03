# Troubleshooting `@softistx/janus-oidc`

Installing `@softistx/janus*` fails with a 401 or 404? See
[the install entry](https://github.com/softistx/janus/blob/develop/packages/janus/docs/troubleshooting.md#installing-softistx-packages).

Each entry is headed by the text you see. A wiring mistake is a `TypeError`,
thrown when the provider or its handlers are made. This package defines no error
class of its own.

## Index

- [`claims` finds the wrong user, or none, with several issuers](#claims-finds-the-wrong-user-or-none-with-several-issuers)
- [`createOidcProvider: claims must be a function`](#createoidcprovider-claims-must-be-a-function)
- [`createOidcProvider: scopeClaims.<scope> must be a list of claim names`](#createoidcprovider-scopeclaimsscope-must-be-a-list-of-claim-names)
- [`createOidcProvider: acrValuesSupported must be a list of non-empty values without spaces`](#createoidcprovider-acrvaluessupported-must-be-a-list-of-non-empty-values-without-spaces)
- [`idToken.lifetime: "…" is not a duration; write a number followed by ms, s, m, h or d`](#idtokenlifetime-soon-is-not-a-duration-write-a-number-followed-by-ms-s-m-h-or-d-)
- [`createOidcProvider: paths.userinfo …`](#createoidcprovider-pathsuserinfo-)
- [`createOidcProvider: keys: …`](#createoidcprovider-keys-)
- [`createOidcProvider: no tokenResponse hook was made for this server's issuer`](#createoidcprovider-no-tokenresponse-hook-was-made-for-this-servers-issuer)
- [`createOidcProvider: the provider was wired for another issuer than the OAuth server's`](#createoidcprovider-the-provider-was-wired-for-another-issuer-than-the-oauth-servers-the-id_token-would-carry-the-wrong-iss)
- [`createOidcProvider: the server has no JWKS`](#createoidcprovider-the-server-has-no-jwks)
- [`createOidcProvider: no resource of the server offers the 'openid' scope`](#createoidcprovider-no-resource-of-the-server-offers-the-openid-scope)
- [`createOidcProvider: no current signing key`](#createoidcprovider-no-current-signing-key)
- [`createOidcProvider: the OAuth metadata endpoint answered <status>`](#createoidcprovider-the-oauth-metadata-endpoint-answered-status)
- [`createOidcProvider: paths.endSession needs the endSession option`](#createoidcprovider-pathsendsession-needs-the-endsession-option)
- [`createOidcProvider: endSession.endSession and endSession.confirm must be functions`](#createoidcprovider-endsessionendsession-and-endsessionconfirm-must-be-functions)
- [`createOidcProvider: endSession.defaultRedirect …`](#createoidcprovider-endsessiondefaultredirect-)
- [`createOidcProvider: paths.endSession …`](#createoidcprovider-pathsendsession-)
- [A logout without `post_logout_redirect_uri` reaches your `confirm` page](#a-logout-without-post_logout_redirect_uri-reaches-your-confirm-page)
- [`post_logout_redirect_uri is not registered for this client: no redirect is made`](#post_logout_redirect_uri-is-not-registered-for-this-client-no-redirect-is-made)
- [The end-session endpoint answers 400 or 405](#the-end-session-endpoint-answers-400-or-405)
- [End-session refusal codes (`error_reason`)](#end-session-refusal-codes-error_reason)
- [`createOidcProvider: backchannelLogout needs the backchannelLogout option`](#createoidcprovider-backchannellogout-needs-the-backchannellogout-option)
- [`createOidcProvider: backchannelLogout.retries must be a whole number from 0 to 5`](#createoidcprovider-backchannellogoutretries-must-be-a-whole-number-from-0-to-5)
- [`createOidcProvider: backchannelLogout.concurrency must be a whole number from 1 to 64`](#createoidcprovider-backchannellogoutconcurrency-must-be-a-whole-number-from-1-to-64)
- [`createOidcProvider: backchannelLogout.fetch must be a function`](#createoidcprovider-backchannellogoutfetch-must-be-a-function)
- [`createOidcProvider: backchannelLogout.now must be a function`](#createoidcprovider-backchannellogoutnow-must-be-a-function)
- [`createOidcProvider: backchannelLogout.tokenLifetime must be at most '10m'`](#createoidcprovider-backchannellogouttokenlifetime-must-be-at-most-10m)
- [A client was not told: `skipped` or `failed`](#a-client-was-not-told-skipped-or-failed)
- [Userinfo answers 401, 403 or 405](#userinfo-answers-401-403-or-405)
- [A client says the ID Token's `iss` or signature is wrong](#a-client-says-the-id-tokens-iss-or-signature-is-wrong)

---

### `createOidcProvider: claims must be a function`

**When:** `claims` is missing or is not a function. **Fix:** `claims: async ({ id }) => ({ … })`.

### `createOidcProvider: scopeClaims.<scope> must be a list of claim names`

**When:** a scope in `scopeClaims` maps to a string, not an array. With a `scopeClaims` function the same message rejects the discovery, userinfo or token request that called it (a 503 behind the handlers) instead of failing at wiring. **Fix:** `{ roles: ['roles'] }`.

### `createOidcProvider: scopeClaims must return a table of claim names per scope`

**When:** a `scopeClaims` function returned `undefined`, `null`, an array or a number. It rejects the discovery, userinfo or token request that called it (a 503 behind the handlers). **Fix:** return `{ roles: ['roles'] }`, or `{}` for a tenant with no custom scope.

### `createOidcProvider: acrValuesSupported must be a list of non-empty values without spaces`

**When:** `acrValuesSupported` is a string, or an entry is empty or holds a space (`acr_values` is space-delimited, so an entry cannot). **Fix:** `acrValuesSupported: ['urn:example:pwd', 'urn:example:mfa']`.

### `idToken.lifetime: "soon" is not a duration; write a number followed by ms, s, m, h or d …`

**When:** `idToken.lifetime` is not a duration `@softistx/janus` reads (the message names your value). **Fix:** `'10m'`, `'1h'`, or milliseconds as a number.

### `createOidcProvider: paths.userinfo …`

**Messages:** `is not a path` (it starts with `//` or holds `#`), `is not a path or an absolute URL`, `must be an https: URL without a fragment (http: only for localhost)`.

**Fix:** a path from the origin (`/oidc/me`) or an absolute `https:` URL.

### `createOidcProvider: keys: …`

**When:** `tokenResponse({ issuer, keys })` was given something that is not a `SigningKeyStore` (`pass a SigningKeyStore`, `the store has no <method>() method`). **Fix:** pass the store you give `accessTokens.keys`, not its JWKS. A custom store must implement `findCurrentKey(now)`; see `@softistx/janus-oauth`'s keys guide.

### `createOidcProvider: no tokenResponse hook was made for this server's issuer`

**When:** `endpoints(oauth, …)` (a `TypeError`, at wiring), a request through `issuers()` (an `Error`, at request time) meets a server whose issuer no `provider.tokenResponse({ issuer, keys })` was called for. **Why:** that server issues no ID Token, so a discovery document for it would lie.

**Fix:** build the server's options with `tokenResponse: oidc.tokenResponse({ issuer, keys })`, from the same provider, and the same `issuer` string. With several issuers, call it inside `build`. `provider.backchannelLogout` has its own entry for the same cause: [no signing keys for this issuer](#createoidcprovider-no-signing-keys-for-this-issuer-).

### `createOidcProvider: the provider was wired for another issuer than the OAuth server's; the id_token would carry the wrong iss`

**When:** a token request (a `TypeError`, at issuing time) on a server whose `issuer` differs from the one given to `provider.tokenResponse({ issuer, keys })`. No token is stored.

**Why:** the ID Token's `iss` would not be the issuer of the discovery document.

**Fix:** pass the server's own `issuer` string to `tokenResponse`; with several issuers, call it inside `build` with that issuer.

### `createOidcProvider: the server has no JWKS`

**When:** the server issues opaque access tokens. **Fix:** `accessTokens: { format: 'jwt', keys }`. At request time (through `issuers()`) the message continues "…and has no JWKS: give createOAuthServer accessTokens…" as an `Error`.

### `createOidcProvider: no resource of the server offers the 'openid' scope`

**When:** the discovery document is asked of a server none of whose resources lists `openid`. **Fix:** add `openid` (and `profile`, `email`, …) to a resource's `scopes`.

### `createOidcProvider: no current signing key`

**When:** a token response includes `openid` but the signing-key store has no `current` key. The error is a `NoSigningKeyError` from `@softistx/janus-oauth`, an `OAuthError` of code `temporarily_unavailable` and `status` 503: the token endpoint answers `503 { "error": "temporarily_unavailable" }`, the code is not spent and the client can retry. The server's fault, not the client's. **Fix:** run `rotateSigningKeys` at startup and from a schedule. `provider.backchannelLogout` rejects with the same `NoSigningKeyError` when the issuer's store has no current key (it signs the logout token with it).

### `createOidcProvider: the OAuth metadata endpoint answered <status>`

**When:** the discovery document merges `janus-oauth`'s metadata, and its handler did not answer 200. **Why:** typically `issuers()` was given a `createOAuthIssuers` whose `resolve` answers nothing for the rewritten path, or the endpoints' host is not the issuer's. **Fix:** check the issuer's `resolve` for `/.well-known/oauth-authorization-server`.

### `createOidcProvider: paths.endSession needs the endSession option`

**When:** `paths.endSession` is set and `endSession` is not.

**Fix:** pass the `endSession` hooks (see [Logout](guide/end-session.md)), or drop the path.

### `createOidcProvider: endSession.endSession and endSession.confirm must be functions`

**When:** one of the two hooks is missing or is not a function.

**Fix:** `endSession: { endSession: async (ctx) => 'ended', confirm: (ctx) => new Response('Sign out?', { status: 200 }), defaultRedirect: '/signed-out' }`.

### `createOidcProvider: endSession.defaultRedirect …`

**Messages:** `createOidcProvider: endSession.defaultRedirect must be a path or an absolute URL` (not a string), `createOidcProvider: endSession.defaultRedirect is not a path` (it starts with `//` or holds `#`), `createOidcProvider: endSession.defaultRedirect is not a path or an absolute URL`, `createOidcProvider: endSession.defaultRedirect must be an https: URL without a fragment (http: only for localhost)`.

**Fix:** a path from the origin (`/signed-out`) or an absolute `https:` URL.

### `createOidcProvider: paths.endSession …`

**Messages:** `createOidcProvider: paths.endSession is not a path` (it starts with `//` or holds `#`), `createOidcProvider: paths.endSession is not a path or an absolute URL`, `createOidcProvider: paths.endSession must be an https: URL without a fragment (http: only for localhost)`.

**Fix:** a path from the origin (`/oidc/end-session`) or an absolute `https:` URL.

### A logout without `post_logout_redirect_uri` reaches your `confirm` page

**When:** the request has no `post_logout_redirect_uri`, and `confirm` runs with `reason: 'invalidHint'` (or `'missingHint'`, or `'ambiguousClient'`) instead of the session ending.

**Why:** the hint is missing, was not signed by this issuer's keys, is an access token (`typ: at+jwt`), has another `iss`, or names a client other than `client_id`. When the hint is valid but has several audiences and the request names no `client_id`, no client can be identified: `reason: 'ambiguousClient'`. Nothing was ended.

**Fix:** send the ID Token the provider issued as `id_token_hint`, with `client_id` when it has several audiences. Otherwise end the session in your `confirm` route once the user agrees.

### `post_logout_redirect_uri is not registered for this client: no redirect is made`

**When:** the end-session endpoint answers `400 invalid_request` with this description.

**Why:** the URI is not in the client's `postLogoutRedirectUris` (matched exactly: scheme, host, path, query and a trailing slash), or no client could be identified (no `client_id`, and no hint or one with several audiences). Nothing was ended and no redirect was made.

**Fix:** register the URI on the client (`createClient({ postLogoutRedirectUris })`, `post_logout_redirect_uris` in dynamic registration or the metadata document), and send `client_id` or an `id_token_hint`.

### The end-session endpoint answers 400 or 405

**Descriptions:** `send the parameters as application/x-www-form-urlencoded` (a `POST` with another content type), `<name> must not be repeated` (a parameter sent twice), `the body is too large` (a `POST` body over 16 KiB). A URL `client_id` whose metadata document cannot be fetched answers `post_logout_redirect_uri is not registered …` too. A method other than GET or POST is a 405 with `Allow: GET, POST`.

**Fix:** send each parameter once, in the query (GET) or a form body (POST).

### End-session refusal codes (`error_reason`)

**When:** the end-session endpoint refuses a request. The body is `{ "error": "invalid_request", "error_description": "…", "error_reason": "…" }`.

**Why:** the `error_description` is for people and may be reworded; `error_reason` is stable (the `EndSessionRefusalReason` type, with the `END_SESSION_REFUSAL_REASONS` constants, both exported by `@softistx/janus-oidc`). Branch on it, for example to answer a browser (`Accept: text/html`) with your own page and leave API callers the JSON.

| `error_reason` | Status | Cause |
| --- | --- | --- |
| `redirect_not_registered` | 400 | `post_logout_redirect_uri` is not exactly one of the client's `postLogoutRedirectUris` |
| `unknown_client` | 400 | `post_logout_redirect_uri` is sent but no usable client is identified: no `client_id` and no hint (or one with several audiences), an unknown client, or a metadata document that cannot be used |
| `repeated_parameter` | 400 | a parameter is sent more than once |
| `unsupported_content_type` | 400 | a `POST` that is not `application/x-www-form-urlencoded` |
| `body_too_large` | 400 | a `POST` body over 16 KiB |
| `method_not_allowed` | 405 | a method other than GET or POST (`Allow: GET, POST`) |

**Fix:** register the URI and send `client_id` or a hint (first two), or send the request as the [guide](guide/end-session.md#the-request) describes.

### `createOidcProvider: backchannelLogout needs the backchannelLogout option`

**When:** `provider.backchannelLogout` is called on a provider made without the `backchannelLogout` option.

**Fix:** pass `backchannelLogout: {}` (or valid members) to `createOidcProvider`.

### `createOidcProvider: backchannelLogout.retries must be a whole number from 0 to 5`

**When:** the provider is made with `retries` that is not an integer from 0 to 5.

**Fix:** pass a whole number from 0 (one attempt) to 5.

### `createOidcProvider: backchannelLogout.concurrency must be a whole number from 1 to 64`

**When:** the provider is made with `concurrency` that is not an integer from 1 to 64.

**Fix:** pass a whole number from 1 to 64 (the default is 8).

### `createOidcProvider: backchannelLogout.fetch must be a function`

**When:** the provider is made with a `fetch` that is not a function.

**Fix:** pass `(url, init) => Promise<Response>`, or leave it out for the address-guarded default.

### `createOidcProvider: backchannelLogout.now must be a function`

**When:** the provider is made with a `now` that is not a function.

**Fix:** pass `() => Date`, or leave it out for the system clock.

### `createOidcProvider: backchannelLogout.tokenLifetime must be at most '10m'`

**When:** the provider is made with a `tokenLifetime` over 10 minutes (a logout token is meant to be used at once). A duration that is not one (`timeout`, `retryDelay`, `tokenLifetime`) is refused the same way, naming the member.

**Fix:** pass a duration such as `'2m'`, at most `'10m'`.

### `createOidcProvider: no signing keys for this issuer: …`

**When:** `provider.backchannelLogout` is called for a server.

**Why:** no `tokenResponse` hook was made for that issuer in this process and the request carries no `keys` (a background job after a restart, an issuer from `createOAuthIssuers`).

**Fix:** make the hook first (`createOAuthServer({ tokenResponse: provider.tokenResponse(...) })`), or pass the issuer's `keys` in the request.

### `backchannelLogout: subject must be the non-empty id of the user`

**Why:** the request's `subject` is empty or not a string.

**Fix:** pass the user's id, the `sub` of the ID Tokens.

### `backchannelLogout: sid must be a non-empty string`

**Why:** a `sid` was passed but is empty or not a string.

**Fix:** leave `sid` out, or pass the session id the ID Tokens carry (`session.id` of the `Authenticated` given to `approve`).

### `backchannelLogout: clientIds must be a list of client ids`

**Why:** `clientIds` is not an array of non-empty strings.

**Fix:** pass the ids of the clients that hold a session of the user, for example `['app-a', 'app-b']`.

### A client was not told: `skipped` or `failed`

**When:** `provider.backchannelLogout` returns `outcome: 'skipped'` or `'failed'` for a client.

**Why:** `unknownClient` (not in the store), `noUri` (no `backchannel_logout_uri`), `sidRequired` (the client registered `backchannel_logout_session_required` and you passed no `sid`). `failed` carries a fixed `error`: `network` (a network error), `blocked` (the address guard refused a private or loopback address, or a host or port outside `allowHosts` and `allowPorts`: final; a host that does not resolve is retried first, then reported as `blocked`), `timeout`, `status <n>` (a final 4xx or redirect, never followed, or a 5xx, 408 or 429 after the retries), `store` (reading the client failed), `signing`, or `invalid uri` (a stored URI that is not `https:`; nothing is sent). A client metadata document's fields are ignored.

**Fix:** register the URI on the client, pass the `sid` of the user's session (a `sidRequired` client is skipped otherwise, and an approval made with a bare user issued ID Tokens without one), and read `status` or `error` of the result. A client that must be reached on a private address needs `allowPrivateAddresses: true` or your own `fetch`.

### Userinfo answers 401, 403 or 405

| Status | `WWW-Authenticate` | Cause |
| --- | --- | --- |
| 401 | `Bearer realm="userinfo"` | No bearer token was sent |
| 401 | `…, error="invalid_token"` | Unknown, lapsed or revoked token, token for another resource, deactivated user, or a client-only token (the `client_credentials` grant has no user, so userinfo refuses it) |
| 403 | `…, error="insufficient_scope", scope="openid"` | The token was granted without `openid` |
| 401 | `DPoP realm="userinfo", error="invalid_token", algs="…"` | A DPoP-bound token sent as `Authorization: Bearer`, or an unbound one sent as `DPoP` |
| 401 | `DPoP realm="userinfo", error="invalid_dpop_proof", error_description="…", algs="…"` | A DPoP-bound token with a missing, malformed, replayed or wrong-request proof (`htm`, `htu`, `ath`), or a proof of another key. The description, also in the JSON body, names the failed check (e.g. `ath does not match the access token`) |
| 401 | `DPoP realm="userinfo", error="use_dpop_nonce", algs="…"` and a `DPoP-Nonce` header | The OAuth server uses nonces: sign a new proof that carries it |
| 405 | | A method other than GET and POST |

For a 401 with a valid token, check that the token's resource is the `resource` given to `endpoints()`. For a DPoP 401, the proof's `htu` must be the URL userinfo is reached at: behind a proxy the internal URL never matches, so rebuild the `Request` with the public one. The reasons are in the [DPoP guide](https://github.com/softistx/janus/blob/develop/packages/janus-oauth/docs/guide/dpop.md#what-a-proof-is-checked-for).

### A client says the ID Token's `iss` or signature is wrong

- `iss` is the `issuer` passed to `tokenResponse`; the discovery document's `issuer` is the server's. They must be the same string, trailing slash included.
- The signature verifies with the JWKS at `jwks_uri` (the `kid` in the header). A client with a stale JWKS fails after a rotation: it should refetch on an unknown `kid`; keep `lead` at least as long as its cache.

### `claims` finds the wrong user, or none, with several issuers

**When:** users live in one pool per issuer (`issuers()`) and `claims` looks the
id up in a single one. **Why:** the same id or e-mail can exist in two
partitions, and `claims` cannot tell which tenant the request is for from the
user alone. **Fix:** read the third argument,
`claims: async ({ id }, scopes, { issuer }) => …`, and look the user up within
that issuer.
