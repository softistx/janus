# JWT access tokens

By default an access token is opaque: a random string, stored hashed, looked up
on every call. With `accessTokens: { format: 'jwt', keys }` it is an
[RFC 9068](https://www.rfc-editor.org/rfc/rfc9068) JWT signed with the `current`
key of a [`SigningKeyStore`](keys.md), with [`jose`](https://github.com/panva/jose).
Refresh tokens stay opaque.

```ts
import {
	createMemorySigningKeys,
	createOAuthServer,
	rotateSigningKeys,
} from '@softistx/janus-oauth';

const keys = createMemorySigningKeys(); // a database adapter in production
await rotateSigningKeys(keys, { now: new Date(), lead: '1h', retireAfter: '2h' });

const oauth = createOAuthServer({
	auth, store, issuer, resources,
	accessTokens: { format: 'jwt', keys },
});
```

`format: 'jwt'` without `keys`, or a format other than `'opaque'` and `'jwt'`,
does not compile (a `TypeError` at wiring time in plain JavaScript). Without the
option nothing changes. Switching on later is safe: opaque tokens already issued
keep working until they expire, since a bearer without the JWT shape is looked
up by its hash as before.

## What is signed

Header: `alg` (the key's, `ES256` or `EdDSA`), `typ: at+jwt`, `kid`.

| Claim | Is |
| --- | --- |
| `iss` | The issuer, as given to `createOAuthServer` |
| `sub` | The user's id |
| `aud` | The resource the token is for (RFC 8707) |
| `client_id` | The client |
| `scope` | Space-separated, as in the token response |
| `jti` | A fresh unique id |
| `iat`, `exp` | Seconds; `exp` is `lifetimes.accessToken` after `iat` |
| `authorization_details` | The [RFC 9396](authorization-details.md) details the token holds (section 9.1); left out when it holds none |

The record in the store keeps the hash of the whole JWT, so the `OAuthStore`
port is unchanged and revocation (`oauth.revoke()`, a revoked grant, a
deactivated user) works as for an opaque token.

## Custom claims

A resource server that reads roles from the token needs them in it. Give
`accessTokens.claims` a function; what it returns is merged into the payload at
signing time.

```ts
const oauth = createOAuthServer({
	auth, store, issuer, resources,
	accessTokens: {
		format: 'jwt',
		keys,
		claims: async ({ subject, clientId, scopes, audience }) => ({
			roles: await rolesOf(subject), // { roles: ['admin'] } in the JWT
		}),
	},
});
```

- It is given data only: `subject` (the user's id), `clientId`, `scopes` (this
  token's), `audience` (the resource) and `authorizationDetails` (a required
  copy of this token's [authorization details](authorization-details.md), `[]`
  when none). It also gets the grant's `authTime` (a `Date`), `acr` and `amr`
  (the values the approval passed, kept on the grant and across refreshes), each
  present only when the approval gave it. It may return a promise, or nothing.
- It runs on every code exchange and every refresh, so a refreshed token carries
  the user's current roles; keep it fast, it sits on the token endpoint.
- **Reserved claims are refused, not ignored**: returning `iss`, `sub`, `aud`,
  `exp`, `iat`, `nbf`, `jti`, `client_id`, `scope`, `cnf`, `act`, `may_act` or
  `authorization_details` (`RESERVED_ACCESS_TOKEN_CLAIMS`) throws a `TypeError` and no token is stored,
  so a bug cannot silently forge an identity, a scope, a DPoP key binding (`cnf`, set by the server for a [DPoP-bound](dpop.md) token) or a delegation (`act`, set by a [token exchange](token-exchange.md); `may_act` is reserved for later). The same goes for a
  hook that throws or returns a non-object.
- **`acr`, `amr` and `auth_time` (RFC 9068 §2.2.1, RFC 9470) are opt-in**: the
  server does not add them by default, so no existing token changes. Add them
  from the hook, mind `auth_time` is in seconds:

  ```ts
  claims: ({ authTime, acr, amr }) => ({
  	...(acr === undefined ? {} : { acr }),
  	...(amr === undefined ? {} : { amr }),
  	...(authTime === undefined ? {} : { auth_time: Math.floor(authTime.getTime() / 1000) }),
  }),
  ```

  A resource server then reads them for step-up (RFC 9470). They are only as
  good as what `approve` was given (`authTime`, `acr`, `amr`).
- Any other name is yours, including `azp` and `sid`; the server sets none of them in the access token (the `sid` lives in the ID Token), so keep to names that no standard gives a meaning you do not intend.
- `claims` needs `format: 'jwt'`; with opaque tokens there is nothing to carry
  it, and wiring it is a `TypeError`.
- **Introspection does not return them**: the store keeps only the hash of the
  JWT, and the answer stays the fixed RFC 7662 fields. A resource server that
  needs the claims reads the verified JWT.

## Narrowing the scopes per token

The token carries every scope the grant allows. To drop some for a subject (a
user who lost a right since consent), give `accessTokens.scopes` a function. It
works with opaque and JWT tokens, and runs before `claims`.

```ts
const oauth = createOAuthServer({
	auth, store, issuer, resources,
	accessTokens: {
		scopes: async ({ subject, scopes }) => {
			// scopesOf is your own lookup: the scopes this subject may still use.
			const allowed = await scopesOf(subject);
			return scopes.filter((scope) => allowed.includes(scope));
		},
	},
});
```

- It is given `subject`, `subjectType` (`'client'` for a client-only token,
  absent for a user), `clientId`, `audience` and `scopes`: the most this token
  may carry (a copy). It may return a promise.
- It runs on every code, refresh, device code, token exchange and client
  credentials exchange. Its result is the access token's `scope` (claim and
  stored record) and the `scope` of the token response; the `claims` and
  `tokenResponse` hooks see the narrowed scopes.
- The result is de-duplicated and sorted alphabetically, in the `scope` claim,
  the stored record and the token response.
- **Narrow only**: a scope that is not in `scopes` throws a `TypeError` and no
  token is stored. An empty result answers `invalid_scope`. It is not called
  when the token has no scope to begin with.
- **A refresh keeps the original grant as the upper bound**: the refresh token
  is stored with the grant's scopes, only the access token is narrowed, so a
  later refresh carries a scope again once the hook allows it. `scopes` is then
  what the refresh asked for, at most the grant.
- The authorization code and the device approval are spent before the hook
  answers: a refusal (`invalid_scope` or a `TypeError`) costs the client its
  code, and it starts the flow again. A refused refresh leaves the refresh
  token valid and not rotated, so the client can retry once the hook allows it.

## Client tokens (`client_credentials`)

A token from the [client credentials grant](client-credentials.md) has `sub` and `client_id` both equal to the client id, `aud` the resource and no `act`. The `claims` hook sees `subjectType: 'client'` (absent for a user token), so it can add claims for a service and none for a user:

```ts
accessTokens: {
	format: 'jwt',
	keys,
	claims: (context) => (context.subjectType === 'client' ? { kind: 'service' } : { kind: 'user' }),
},
```

Introspection answers `sub` the client id.

## Delegated tokens (`act`)

A token minted by a [token exchange](token-exchange.md) in `delegation` mode carries the RFC 8693 `act` claim beside the usual ones: `act: { sub, client_id }`, the actor and the client it acts through. `sub` stays the user. `impersonation` and every other token have no `act`. Because the claim is reserved, the `claims` hook cannot add or change it.

```json
{ "iss": "https://id.example.com", "sub": "user-1", "client_id": "reports-service", "aud": "https://reports.example.com/api", "scope": "read", "act": { "sub": "reports-service", "client_id": "reports-service" } }
```

`client_id` is the exchanging client, not the client that issued the subject token. Verify offline as usual; read `act` from the verified payload, and introspect for the live answer.

## Verifying

`oauth.authenticate(request, { resource })` is the check to use in your API. For
a JWT it verifies the signature with the key named by `kid` among the keys
published at that instant (a `current` or `retired` key; a retired key past its
`publishUntil` fails), `typ`, `iss` and `exp`, then does what it does for an
opaque token: the store (revoked or lapsed?), the user, the grant, the resource.
A token signed by the previous key still verifies while that key is published.

A resource server on another host may check the signature alone against
`jwks_uri`. It then misses a revocation until `exp`; use introspection when that
matters.

## The endpoints

`createOAuthEndpoints` adds, with JWT access tokens on:

- `jwks`: `GET /jwks.json` (`endpoints: { jwks }` to move it), the public
  members of the published keys, `Cache-Control: public, max-age=300`, any origin.
  The metadata announces it as `jwks_uri`. Keep `lead` at least the cache time.

### Introspection

RFC 7662, `POST /introspect` with a form body `token` (and an ignored
`token_type_hint`). It is **off unless you pass `introspection: { authorize }`**,
and it answers only a **confidential client** that authenticated with
`client_secret_basic` ([Client authentication](client-authentication.md)):
no Basic header, a public client or a wrong secret is a 401 `invalid_client`.
`authorize(request, client)` then decides what that client may ask about. It
gets a clone of the request, body unread, and the authenticated client; `false`
answers 401 `invalid_client`. Answer `{ resources: [...] }` to admit the caller
for the tokens of those resources only: any other token is `{ "active": false }`,
so a resource server learns nothing about tokens that are not for it (RFC 7662
§4). `true` admits every resource: use it for a trusted gateway only.
Anything else (`undefined`, `{}`, `null`) is a refusal.

```ts
const endpoints = createOAuthEndpoints(oauth, {
	consentUrl: '/consent',
	introspection: {
		authorize: (_request, client) =>
			client.id === mcpServerClientId && { resources: ['https://api.example.com/mcp'] },
	},
});
```

The `true` form, for a trusted gateway:

```ts
introspection: { authorize: (_request, client) => client.id === gatewayClientId },
```

A live access token (JWT or opaque) answers `active: true` with `scope`,
`client_id`, `token_type`, `exp`, `iat`, `sub`, `aud`, `iss` and, for a JWT,
`jti`; a DPoP-bound token answers `token_type: "DPoP"` and `cnf: { jkt }` ([DPoP](dpop.md#introspection-and-userinfo)); a delegated token answers `act: { sub, client_id? }` ([token exchange](token-exchange.md#the-actor)), read from the stored record, so for opaque tokens as well. Anything else (unknown, lapsed, revoked, malformed, a refresh token) is
`{ "active": false }`. The metadata announces `introspection_endpoint` and
`introspection_endpoint_auth_methods_supported: ["client_secret_basic"]`.

Without HTTP, and the JWKS likewise (`undefined` with opaque tokens):

```ts
const r = await oauth.introspect({ token }, { resources: ['https://api.example.com/mcp'] });
const jwks = await oauth.jwks?.();
```

## Traps

- An offline signature check misses a revocation: call `oauth.authenticate()` or introspect.
- Run `rotateSigningKeys()` before the first token: issuing without a `current` key throws a `NoSigningKeyError`, answered 503 `temporarily_unavailable` (see [troubleshooting](../troubleshooting.md)).
- `retireAfter` at least `lifetimes.accessToken`, or a token outlives its key and is refused.
- Introspection needs a confidential client; an `authorize` that admits every one of them is still a token oracle: prefer `{ resources }` to `true`.
- A JWT is readable by anyone who holds it: put nothing secret in claims (none are added beyond the table and your `claims` hook). That includes `authorization_details`: the claim shows the client, and anyone who holds the token, exactly what was authorized, so keep a detail to what the holder may read.
