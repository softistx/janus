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

**When:** `endpoints(oauth, …)` (a `TypeError`, at wiring) or a request through `issuers()` (an `Error`, at request time) meets a server whose issuer no `provider.tokenResponse({ issuer, keys })` was called for. **Why:** that server issues no ID Token, so a discovery document for it would lie.

**Fix:** build the server's options with `tokenResponse: oidc.tokenResponse({ issuer, keys })`, from the same provider, and the same `issuer` string. With several issuers, call it inside `build`.

### `createOidcProvider: the provider was wired for another issuer than the OAuth server's; the id_token would carry the wrong iss`

**When:** a token request (a `TypeError`, at issuing time) on a server whose `issuer` differs from the one given to `provider.tokenResponse({ issuer, keys })`. No token is stored.

**Why:** the ID Token's `iss` would not be the issuer of the discovery document.

**Fix:** pass the server's own `issuer` string to `tokenResponse`; with several issuers, call it inside `build` with that issuer.

### `createOidcProvider: the server has no JWKS`

**When:** the server issues opaque access tokens. **Fix:** `accessTokens: { format: 'jwt', keys }`. At request time (through `issuers()`) the message continues "…and has no JWKS: give createOAuthServer accessTokens…" as an `Error`.

### `createOidcProvider: no resource of the server offers the 'openid' scope`

**When:** the discovery document is asked of a server none of whose resources lists `openid`. **Fix:** add `openid` (and `profile`, `email`, …) to a resource's `scopes`.

### `createOidcProvider: no current signing key`

**When:** a token response includes `openid` but the signing-key store has no `current` key. The error is a `NoSigningKeyError` from `@softistx/janus-oauth`, an `OAuthError` of code `temporarily_unavailable` and `status` 503: the token endpoint answers `503 { "error": "temporarily_unavailable" }`, the code is not spent and the client can retry. The server's fault, not the client's. **Fix:** run `rotateSigningKeys` at startup and from a schedule.

### `createOidcProvider: the OAuth metadata endpoint answered <status>`

**When:** the discovery document merges `janus-oauth`'s metadata, and its handler did not answer 200. **Why:** typically `issuers()` was given a `createOAuthIssuers` whose `resolve` answers nothing for the rewritten path, or the endpoints' host is not the issuer's. **Fix:** check the issuer's `resolve` for `/.well-known/oauth-authorization-server`.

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
