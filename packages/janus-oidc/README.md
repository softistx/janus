# @softistx/janus-oidc

An OpenID Connect provider on top of
[`@softistx/janus-oauth`](https://github.com/softistx/janus/tree/develop/packages/janus-oauth):
the **ID Token** your authorization server adds to the token endpoint's answer, the
**userinfo** endpoint and the **discovery** document, for one issuer or for
several. Your OAuth server stays the one that signs in users, asks consent and
issues tokens; this package only adds what OpenID Connect asks on top.

The ID Token is signed with the same signing keys as the JWT access tokens, so
the JWKS `janus-oauth` already serves verifies both. Specs validate the token
with [`oauth4webapi`](https://github.com/panva/oauth4webapi) over a full
authorization-code flow with PKCE and a nonce.

## Install

Public on npmjs:

```sh
bun add @softistx/janus-oidc @softistx/janus-oauth @softistx/janus
bun add -d typescript        # 6 or 7
```

Both peers are required: `@softistx/janus-oauth`, whose server, endpoints and
signing keys it extends, and `@softistx/janus` (durations). `jose` is a
dependency, not a peer: no type of it crosses the surface.

## Usage

The hook has to exist when the OAuth server is built, so the provider is made
first and attached afterwards:

```ts
import { createOAuthEndpoints, createOAuthServer } from '@softistx/janus-oauth';
import { createOidcProvider } from '@softistx/janus-oidc';

const issuer = 'https://id.example.com';
const resource = 'https://id.example.com/userinfo';

const oidc = createOidcProvider({
	// every claim you know; the scopes decide which are released
	claims: async ({ id }) => {
		const user = await directory.find(id);
		return { name: user.name, email: user.email, email_verified: user.verified };
	},
});

const oauth = createOAuthServer({
	auth, // your janus() instance
	store,
	issuer,
	resources: { [resource]: { scopes: ['openid', 'profile', 'email'] } },
	defaultResource: resource,
	accessTokens: { format: 'jwt', keys }, // the signing keys, rotated with rotateSigningKeys
	tokenResponse: oidc.tokenResponse({ issuer, keys }), // adds id_token
});

const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' });
const openid = oidc.endpoints(oauth, endpoints, { resource });

for (const { method, path, handler } of [...endpoints.routes, ...openid.routes]) {
	app.on(method, path, (c) => handler(c.req.raw));
}
```

A client that asks for the `openid` scope now gets an `id_token` beside its
access token, reads `/userinfo` with that access token, and discovers
everything at `/.well-known/openid-configuration`.

## API

| Export | What it is |
| --- | --- |
| `createOidcProvider(options)` | Makes the provider. Synchronous, no I/O; wrong options are a `TypeError`. |
| `provider.tokenResponse({ issuer, keys })` | The `tokenResponse` hook for `createOAuthServer`: adds `id_token` when the granted scopes include `openid`, **except on the token-exchange grant** (RFC 8693, `@softistx/janus-oauth`'s `tokenExchange`), which gets none even with `openid`: the exchanging client never saw the user authenticate (to confirm, the exchange answer's `scope` can include `openid` and the answer still has no `id_token`). **Nor on the client credentials grant** (`clientCredentials`): a client-only token has no user to identify, and `userinfo` answers it 401 `invalid_token`. One per issuer. |
| `provider.endpoints(oauth, endpoints, { resource })` | `{ discovery, userinfo, urls, routes }` for one server. With the `endSession` option it adds `endSession` (the handler), `urls.endSession` and the `GET` and `POST` routes. |
| `provider.backchannelLogout(oauth, { subject, sid?, clientIds, keys? })` | With the `backchannelLogout` option: POSTs a signed logout token to each listed client's `backchannel_logout_uri` and answers one `OidcBackchannelLogoutResult` per client (`delivered`, `failed` or `skipped`), never throwing for one client. Types: `OidcBackchannelLogoutOptions`, `OidcBackchannelLogoutRequest`, `OidcBackchannelLogoutResult`, `OidcBackchannelLogoutSkip`. [Guide](docs/guide/back-channel-logout.md) |
| `provider.issuers(issuers, { resource })` | `{ handle(request) }` for `createOAuthIssuers`: the response of the discovery or userinfo route, or `null` for any other request. |
| `STANDARD_SCOPE_CLAIMS` | The standard scopes (`profile`, `email`, `address`, `phone`) and the claims each releases, read-only. A `scopeClaims` key naming one of them adds to its claims. |

Options of `createOidcProvider`:

| Option | Default | |
| --- | --- | --- |
| `claims(user, scopes, { issuer })` | required | `user` is `{ id }`; `issuer` is the issuer the request went through (with `issuers()`, the one `resolve` answered), to look the user up in that issuer's partition. A callback may take fewer arguments. Sync or async; returns the standard claims (typed) and any claim of your own. |
| `scopeClaims` | none | Claims your own scopes release: `{ roles: ['roles'] }`. A key naming a standard scope (`profile`, `email`, `address`, `phone`) adds to its claims instead of replacing them (`STANDARD_SCOPE_CLAIMS` is exported, read-only). Also takes a function `({ issuer }) => table` (sync or async) that gives each issuer its own table, for tenants that declare their claims at run time. See [Claims](docs/guide/claims.md#a-table-per-issuer). |
| `acrValuesSupported` | none | The ACR values your application can reach, published as `acr_values_supported` in discovery. |
| `idToken.lifetime` | the access token's | A duration: `'10m'`. |
| `idToken.includeClaims` | `false` | Put the released claims in the ID Token too (Core §5.4); by default they are at userinfo. |
| `paths.userinfo` | `<issuer>/userinfo` | A path from the origin or an absolute URL. |
| `backchannelLogout` | off | `{ fetch?, allowPrivateAddresses?, timeout?, retries?, retryDelay?, tokenLifetime?, concurrency?, now? }` (`{}` for the defaults): turns on Back-Channel Logout 1.0. `provider.backchannelLogout(oauth, { subject, sid?, clientIds })` POSTs a signed `logout+jwt` to each client's `backchannel_logout_uri` and answers one result per client. See [Back-channel logout](docs/guide/back-channel-logout.md). |
| `endSession` | off | `{ endSession(ctx), confirm(ctx), defaultRedirect }`: turns on RP-Initiated Logout 1.0. `endSession` answers `'ended'` or `'otherUser'`, `confirm` returns the `Response` that asks the user, `defaultRedirect` is where a logout with no redirect URI lands. See [Logout](docs/guide/end-session.md). |
| `paths.endSession` | `<issuer>/end-session` | Needs `endSession`. |

Types: `OidcClaims`, `OidcStandardClaims`, `OidcAddress`, `OidcSubject`, `OidcClaimsContext`, `OidcScopeClaims`,
`OidcProviderOptions`, `OidcProvider`, `OidcEndpoints`, `OidcIssuers`,
`OidcTokenSource`, `OidcEndpointOptions`, `OidcIssuersOptions`, `OidcEndSessionOptions`, `OidcEndSessionContext`, `OidcEndSessionResult`, `OidcConfirmContext`, `OidcConfirmReason`.

## What is in the ID Token

`iss`, `sub` (the user id), `aud` (the `client_id`), `exp`, `iat`; `auth_time`
(from the authentication you pass to `approve`), `nonce` (when the request had
one), `at_hash` (left half of the access token's hash: SHA-256 for ES256,
SHA-512 for EdDSA), `sid` (the janus session id of the `Authenticated` given to `approve`, or the `sid` you pass it) and `amr` / `acr` when `approve` was given them. The header
carries the key's `alg` and `kid`. A refresh answers a new ID Token with the
original `auth_time` and no `nonce`.

## Traps

- **Back-channel URIs come from client registrations.** The default transport refuses private, loopback and link-local addresses (`allowPrivateAddresses: true` turns that off); the app supplies the `clientIds`, since the provider keeps no sessions, and the `sid` its ID Tokens carry (the janus session id of the approval; `sid` is reserved, `claims()` cannot set it). Discovery then publishes `backchannel_logout_session_supported`. `@softistx/janus-oauth`'s `store.listGrantsBySid(sid, now)` names the clients of a session ([guide](docs/guide/back-channel-logout.md)).
- **The hook goes into `createOAuthServer`, the handlers come after it.**
  `createOidcProvider` cannot take the server, because the server needs its
  hook; `provider.endpoints(oauth, …)` attaches afterwards.
- **`issuer` and `keys` of the hook are the server's own.** Another issuer
  signs an `iss` the discovery document does not state. `endpoints()` refuses a
  server whose issuer has no hook made here; with several issuers, make the hook
  inside `build`, per issuer.
- **The hook checks the issuer at issuing time.** The server hands the hook its
  own `issuer`; when it differs from the one given to `tokenResponse({ issuer })`
  the exchange rejects with a `TypeError` (a wiring mistake: the `id_token`
  would carry the wrong `iss`) and no token is stored.
- **`tokenResponse({ keys })` and `accessTokens.keys` are the same store.** The ID Token is signed with the first and verified with the JWKS of the second; two stores give a token no published key verifies.
- **JWT access tokens are required**: the ID Token is verified with the JWKS
  `janus-oauth` serves only when `accessTokens: { format: 'jwt', keys }` is on.
- **The `openid` scope must be offered by a resource**, and so must `profile`,
  `email`, … when you want them: `authorize` refuses a scope no resource offers.
- **`claims` may return everything; the scopes release.** A claim no granted
  scope names is dropped, and `sub`, `iss`, `aud`, `exp`, `iat`, `nonce`,
  `at_hash`, `auth_time`, `amr`, `acr`, `sid` can never be set from it.
- **`acr_values`, `max_age`, `prompt` and `login_hint` are kept, not enforced.** `janus-oauth` stores them on the pending request and shows them on `AuthorizationView` (`acrValues`, `maxAge`, `prompt`, `loginHint`). The package neither forces a
  re-authentication nor answers `login_required` / `consent_required`: the
  consent screen you write must handle them (ask again when the session is
  older than `max_age`) and pass the result to `approve`. `auth_time` is in the
  ID Token only when `approve` receives it (the `Authenticated` from `consent()`
  carries it, or pass `authTime`).
- **Discovery before the first key** announces `ES256` in
  `id_token_signing_alg_values_supported`, the algorithm `rotateSigningKeys`
  generates by default; once keys are published it lists theirs.
- **Userinfo accepts tokens of one resource.** Make the userinfo URL a resource
  of the server (or the API's own) and pass it as `resource`: a token for another
  resource is a 401.
- **Userinfo accepts DPoP-bound tokens** (RFC 9449) when the OAuth server has
  the `dpop` option: `Authorization: DPoP <token>` with the request's `DPoP`
  proof, whose `htu` is the URL the request carries (behind a proxy, rebuild
  the `Request` with the public URL). A bound token sent as `Bearer` is a 401.
  The refusal answers `WWW-Authenticate: DPoP realm="userinfo",
  error="invalid_dpop_proof", error_description="…", algs="ES256 EdDSA"`
  (the failed check in a few words, also in the JSON body), and `DPoP-Nonce` for
  `use_dpop_nonce` ([DPoP guide](https://github.com/softistx/janus/blob/develop/packages/janus-oauth/docs/guide/dpop.md)).
- **No `current` signing key is a 503.** The ID Token hook throws
  `NoSigningKeyError` (from `@softistx/janus-oauth`, code
  `temporarily_unavailable`), which the token endpoint answers `503`.
- **A failure rejects.** A `claims` or store failure is thrown for your
  framework's error handling (answer 503), never turned into a 401. The same holds for a `scopeClaims` function.
- **`post_logout_redirect_uris` is exact and checked first.** A URI the client did not register is a 400 `invalid_request` with no redirect, and nothing is ended. Register it on the client (`postLogoutRedirectUris`); a trailing slash is another URI. Every end-session refusal also carries a stable `error_reason` (`EndSessionRefusalReason`, constants `END_SESSION_REFUSAL_REASONS`) beside the human `error_description`.
- **`id_token_hint` is accepted expired**, as RP-Initiated Logout asks; only its signature, `iss`, `aud`, a non-empty `sub` and `typ` (absent or `JWT`: an access token is no hint) are checked. Without a usable hint, `confirm` decides: never end a session for an unproven request.
- **A `scopeClaims` function runs on every discovery and userinfo request** (and each ID Token with `includeClaims`): cache what it reads.

## Documentation

- [Getting started](docs/guide/getting-started.md) — the wiring, step by step
- [Claims and scopes](docs/guide/claims.md) — what each scope releases
- [Discovery](docs/guide/discovery.md) — the document and what `oauth4webapi` reads from it
- [Several issuers](docs/guide/issuers.md) — one provider, an isolated issuer per tenant
- [Back-channel logout](docs/guide/back-channel-logout.md) — logout tokens POSTed to the clients
- [Logout](docs/guide/end-session.md) — RP-Initiated Logout and its `end_session_endpoint`
- [Troubleshooting](docs/troubleshooting.md) — every error message and its fix
- [Roadmap](docs/roadmap.md) — what is next, and what is not planned

## Type safety, counted

**Twenty-nine plausible mistakes, twenty-nine refused at compile time.**
(`check:type-counts` counts the `// @ts-expect-error` directive lines of `test/types/` and fails when this number differs; the header comment of `refusals.ts` that names the directive is a mention, not a case.)
`test/types/refusals.ts` holds one `@ts-expect-error` per mistake (the back-channel ones: a `backchannelLogout.timeout` that is not a duration, and a call without `clientIds`), beside the
wiring that must keep compiling (claims sync or async with custom claims, the
hook in `createOAuthServer`, `endpoints()` and `issuers()`): no `claims`,
`claims` as an object, a standard claim of the wrong type (`email_verified`,
`updated_at`, `address`), a `sub` in the claims, a `claims` that expects a user
record, `scopeClaims` as a string, or a function of the issuer returning a string per scope, a non-boolean `includeClaims`, a bad
`lifetime`, a numeric `paths.userinfo`, the hook without its issuer or keys or
with a JWKS for keys, `endpoints()` without a resource or with the endpoints'
options, `issuers()` with a single server, without `endpoints` or a resource,
or with a per-issuer resource that is not a function of the issuer string,
reassigning the URLs, treating `handle` as always answering, and an `endSession` option whose hook answers a boolean, or that lacks `confirm` or `defaultRedirect`, or whose `defaultRedirect` is not a string.

## Licence

MIT
