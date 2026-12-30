# Authorization

`createOAuthServer()` is the OAuth 2.1 authorization-code flow on top of an
`@softistx/janus` instance. It has no HTTP layer: each step is a method you call
from your own routes, and the consent screen is yours.

## Options

```ts
const oauth = createOAuthServer({
	auth,
	store: createMemoryOAuthStore(),
	issuer: 'https://id.example.com',
	resources: {
		'https://api.example.com/mcp': { scopes: ['read', 'write'] },
		'https://api.example.com/admin': { scopes: ['read'] },
	},
	lifetimes: { code: '60s', request: '10m', accessToken: '1h', refreshToken: '30d', refreshTokenMax: '90d' }, // the defaults
	freshWithin: '10m', // optional
});
```

| Option | Means |
| --- | --- |
| `auth` | Your `janus()` instance. Read for the signed-in user (`authenticate`) and to stop the tokens of a user who is gone or inactive (`findUser`) |
| `store` | An `OAuthStore`; clients are read from it (`store.upsertClient`) |
| `registration` | How other clients become known: metadata documents and dynamic registration, both off by default. See [Client registration](registration.md) |
| `issuer` | Sent as `iss` on every redirect (RFC 9207). `https:` without query or fragment; `http:` for localhost |
| `resources` | The protected APIs by URL, each with the scopes a token for it may carry (at least one: `scopes: []` is a `TypeError` at wiring) |
| `lifetimes` | `code` 60 s, `request` 10 min, `pushedRequest` 60 s (with `pushedAuthorizationRequests`; never longer than `request`), `accessToken` 1 h, `refreshToken` 30 d sliding, `refreshTokenMax` 90 d, `refreshReuseGrace` off (at most 60 s, [the cost](refresh-and-grants.md#a-grace-for-concurrent-refreshes)). Durations as in `@softistx/janus` |
| `freshWithin` | `approve` refuses (`StepUpRequiredError` from `@softistx/janus`, code `STEP_UP_REQUIRED`) a session that proved who it is longer ago than this |
| `pushedAuthorizationRequests` | Turns on `/par` (RFC 9126): `{}` or `{ required: true }`; `lifetimes.pushedRequest` (`'60s'`) is its lifetime. See [Pushed authorization requests](par.md) |
| `clock` | Pass the one given to `janus()` when it is not the system's |

A wrong option is a `TypeError` at wiring time.

## The four steps

### 1. `authorize(params)`

Takes the `/authorize` query (`URLSearchParams` or a record). It refuses what
OAuth 2.1 refuses: `response_type` other than `code`, a missing or non-`S256`
PKCE challenge, a `redirect_uri` that is not a match of one the client
registered (exact, except loopback: [any port](#loopback-redirect-uris)), a missing `resource` (`invalid_target`, RFC 8707), a resource this
server does not serve, a scope that resource does not offer. A parameter given
twice is refused. `state` and `scope` are each capped at 1024 characters: a longer
`state` is `invalid_request` (`state is longer than 1024 characters`, shown to
the user, not redirected), a longer `scope` is `invalid_scope` (`scope is longer
than 1024 characters`). `authorize` also takes `client_id` with a `request_uri` pushed to `/par`: the pushed request is consumed once and kept pending the same way, and every other parameter is ignored ([Pushed authorization requests](par.md)); a `request_uri` that is unknown, used, lapsed or another client's is `invalid_request_uri`, shown and never redirected. A client or a server that requires pushed requests refuses a request without one (`invalid_request`, redirected). A valid request is kept pending and answered as an
`AuthorizationView`: `requestId`, `createdAt` (when the request was made; for a
pushed request, when it was redeemed here, not when it was pushed), `client`, `resource`, `scopes`, `redirectUri`,
`acrValues`, `maxAge`, `prompt`, `loginHint` ([below](#authentication-hints)), `expiresAt`.

```ts
try {
	const pending = await oauth.authorize(url.searchParams);
	return redirect(`/consent?request=${pending.requestId}`);
} catch (error) {
	if (!(error instanceof OAuthError)) throw error;
	// Redirect only when the redirect URI was checked; otherwise show the error.
	return error.redirectTo ? redirect(error.redirectTo) : showError(error.message);
}
```

An error before the client and its redirect URI are checked has no
`redirectTo`: redirecting it would make the server an open redirector.

#### Authentication hints

`/authorize` and `/par` keep four OpenID Connect parameters on the pending
request and show them on the view, so a sign-in screen of your own can ask for
a stronger or fresher proof, or route by the user:

| View member | Parameter | When not sent |
| --- | --- | --- |
| `acrValues` | `acr_values`, space-delimited, kept in order without repeats | `[]` |
| `maxAge` | `max_age`, seconds, a non-negative integer up to 2147483647 | `null` |
| `prompt` | `prompt`, space-delimited: `none`, `login`, `consent`, `select_account` | `[]` |
| `loginHint` | `login_hint` | `null` |

An unknown `prompt` value, `none` with another value, a `max_age` that is not
a non-negative integer, and an `acr_values` or `login_hint` over 1024
characters are `invalid_request` (redirected at `/authorize`, answered as JSON
at `/par`). A pushed request keeps them through its redemption.

**The package keeps and exposes them; it enforces none.** Your application
decides what proof to demand: re-authenticate when `prompt` has `login` or the
session is older than `maxAge`, step up to a method that reaches an `acrValues`
entry, prefill the sign-in with `loginHint`, then pass the result to `approve`
(`authTime`, `acr`, `amr`). The one thing it does refuse: approving a request
that sent `max_age` with `authTime: null`, an
[unknown authentication time](openid-hooks.md#an-unknown-authentication-time). `prompt=none` is not handled: the package never
answers `login_required` or `consent_required`.

```ts
const view = await oauth.request(requestId);
const stale =
	view?.maxAge != null && sessionAgeSeconds > view.maxAge;
if (view?.prompt.includes('login') || stale) return redirect('/sign-in?again=1');
const wanted = view?.acrValues[0]; // the client's first choice
```

### 2. The consent screen (yours)

`oauth.request(requestId)` shows what to render (`null` when unknown, decided
or lapsed). `oauth.consent(request, requestId)` does it together with the
signed-in user: `{ authorization, signedIn }`, `signedIn` being `null` for an
anonymous request, which you send to your sign-in and back.

```ts
const consent = await oauth.consent(request, requestId);
if (consent === null) return showError('This request has expired.');
if (consent.signedIn === null) return redirect(`/sign-in?next=/consent?request=${requestId}`);
```

### 3. `approve(who, requestId, { scopes })` or `deny(requestId)`

```ts
const { redirectTo } = await oauth.approve(consent.signedIn, requestId, { scopes: ['read'] });
return redirect(redirectTo); // ?code=…&state=…&iss=…
```

The answer also holds a `receipt`, to [undo this approval](refresh-and-grants.md#undoing-an-approval) if your own work after it fails; keep it on the server.

`who` is the `Authenticated` that `consent()` or `auth.authenticate()` answered,
or a bare `{ id }` user. `scopes` is a subset of what was asked: a user may
allow fewer, never more, and never none (`invalid_scope` both ways, and the request stays pending: an empty list would revoke the grant the user already gave, so allow one scope or `deny`). A
request is decided once, even under a double submit. With `freshWithin` set,
pass the `Authenticated` (a bare user is a `TypeError`); a stale session throws
`StepUpRequiredError` and consumes nothing. For a second factor, rely on your
sign-in: `signIn` already asks for it when the user has one.

`deny(requestId)` redirects with `error=access_denied`, `state` and `iss`.

To refuse for another reason, pass `error` (and a `description`). When the
session cannot meet the `acr_values` or `max_age` the request asked for, answer
`unmet_authentication_requirements` (OpenID Connect Core, RFC 9470); the client
gets the standard error instead of a request left pending:

```ts
const view = await oauth.request(requestId);
if (view?.acrValues?.length && !meets(view.acrValues, session)) {
  const { redirectTo } = await oauth.deny(requestId, {
    error: 'unmet_authentication_requirements',
    description: 'a second factor is required',
  });
  return redirect(redirectTo); // ?error=unmet_authentication_requirements&state=…&iss=…
}
```

`error` is one of `access_denied` (default), `unmet_authentication_requirements`,
`login_required`, `consent_required`, `interaction_required` and
`temporarily_unavailable`; any other value is a `TypeError` and the request stays pending.

Approving records the grant: one per user, client and resource, whose scopes
the latest consent sets.

To bind the grant to one object (a workspace the user picked), pass `bound`:
`oauth.approve(who, requestId, { scopes, bound: { type: 'workspace', id: 'w-1' } })`.
Check that the user may use that object first: the server stores it and answers
it as `principal.bound`, and never enforces it. See
[Bound grants](refresh-and-grants.md#bound-grants).

### Protect the consent form

`approve` trusts its caller: a request id is bound to no session. Your consent
route must therefore check a CSRF token on the approve and deny POST, and the
page must refuse framing (`Content-Security-Policy: frame-ancestors 'none'`),
or another site could approve in the user's name. `approve` does not re-check
that the client or the user is still active; `exchangeCode` does (and the
grant), and `authenticate` checks the user at each call, so the exposure is one
code lifetime.

### 4. `exchangeCode(params)` and `authenticate(request, { resource })`

```ts
try {
	return Response.json(await oauth.exchangeCode(new URLSearchParams(await request.text())));
} catch (error) {
	if (error instanceof OAuthError) return Response.json(error.toJSON(), { status: error.status });
	throw error;
}
```

`oauth.exchange(params)` serves the whole token endpoint: it picks
`exchangeCode` or the refresh grant by `grant_type`. The code request carries `grant_type=authorization_code`, `code`,
`redirect_uri`, `client_id`, `resource` and `code_verifier`. It answers
`access_token` and `refresh_token` (opaque, stored as `sha256`), `token_type`,
`expires_in` and `scope`. The refresh token is used through
[`exchange()`](refresh-and-grants.md). Every mismatch is `invalid_grant`: the client, the redirect URI, the
resource, the PKCE verifier. So is a standing that lapsed since `approve`: the
grant was revoked (`the grant was revoked`), the user is gone or inactive
(`the user is gone or inactive`), or a narrower re-consent left none of the
code's scopes (`the grant no longer allows any scope of this code`). **A code is single use**: any try spends it, and a
replay revokes the grant and the tokens it opened (RFC 9700).

Your API asks who a bearer token belongs to:

```ts
const who = await oauth.authenticate(request, { resource: 'https://api.example.com/mcp' });
if (who === null) return new Response(null, { status: 401 });
// { userId, clientId, grantId, scopes }
```

`null` for no bearer, an unknown, lapsed or revoked token, a token for another
resource (tokens are audience-bound), a user who is gone or inactive, or a grant that is revoked or no longer allows
any of the token's scopes (the `scopes` returned are those the grant still allows). **A
store outage rejects**: answer 503, never 401.

### Loopback redirect URIs

A native client (a command-line tool, a desktop app) listens on a port it picks
when it starts, so it cannot register that port in advance. RFC 8252 §7.3
therefore has the server accept any port for a loopback redirect URI. `authorize`
does:

| Registered | Accepted | Refused |
| --- | --- | --- |
| `http://127.0.0.1/callback` or `http://127.0.0.1:5000/callback` | `http://127.0.0.1:61234/callback` | another path or query, `https:`, `localhost`, `[::1]`, `127.0.0.2` |
| `http://[::1]/callback` | `http://[::1]:49152/callback` | `127.0.0.1` (the two literals never match each other) |
| `http://localhost:5000/callback` | the same URL only | `http://localhost:6000/callback` |
| `http://localhost/callback` (no port) | `http://localhost:6000/callback` | |

**`localhost` is exact** unless you wrote its entry without a port: RFC 8252 §8.3
recommends the IP literals because a name can resolve to something that is not
the local machine, and a registered `localhost:5000` is a client that asked for
that port. A client that wants any port on `localhost` registers
`http://localhost/callback`. Host, path and query stay exact, and the redirect
the server sends carries the port that was asked; the token request must repeat
that same `redirect_uri`.

## Errors

`approve` and `deny` throw `OAuthError('invalid_request')` for a request that is
unknown, already decided or lapsed. `authenticate` throws a `TypeError` for a
`resource` that was not given to `createOAuthServer`: that is a wiring mistake.
`s256Challenge(verifier)` computes the PKCE challenge, for clients and tests.

`OAuthError` carries the protocol's `code` (`invalid_request`, `invalid_client`,
`invalid_grant`, `invalid_scope`, `invalid_target`, `invalid_request_uri`, `unsupported_grant_type`,
`unsupported_response_type`, `access_denied`, `temporarily_unavailable`, and for
registration `invalid_redirect_uri` and `invalid_client_metadata`), a `message` for the
`error_description`, the HTTP `status`, `toJSON()` for a token endpoint's body,
and `redirectTo` when the error goes back to the client.

`temporarily_unavailable` (RFC 6749 §4.1.2.1) is thrown as a `NoSigningKeyError`
when JWT access tokens are on and the key store holds no `current` signing key.
It has `status` 503 and the token endpoint answers it as such; the grant is not
spent, so the client retries once [`rotateSigningKeys`](keys.md) has run. A host
that serves several tenants tests `error instanceof NoSigningKeyError` to tell a
tenant whose keys are not rotated yet from any other failure.

```ts
import { NoSigningKeyError } from '@softistx/janus-oauth';

try {
  tokens = await oauth.exchangeCode(params);
} catch (error) {
  if (error instanceof NoSigningKeyError) {
    // error.status === 503; the endpoints already answer it
  }
  throw error;
}
```

## Next

Rotating refresh tokens, revocation and the user's grants are in
[Refresh, revocation and grants](refresh-and-grants.md). Clients that
arrive by metadata document or dynamic registration are in
[Client registration](registration.md). The fetch handlers that serve all of
this over HTTP, and the resource server's metadata and challenges, are in
[Endpoints and MCP](endpoints.md).
