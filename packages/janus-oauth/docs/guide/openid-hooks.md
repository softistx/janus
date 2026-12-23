# OpenID Connect hooks

`@softistx/janus-oauth` stays OAuth. These hooks are what a companion that
issues ID Tokens [`@softistx/janus-oidc`](https://github.com/softistx/janus/blob/develop/packages/janus-oidc/README.md) ([getting started](https://github.com/softistx/janus/blob/develop/packages/janus-oidc/docs/guide/getting-started.md)) needs from it, and they are usable on
their own.

## `nonce`, `authTime`, `amr`, `acr`, `sid`

Five optional fields travel from the authorization request and the user's
decision to every record the flow writes:

| Field | Comes from | Carried by |
| --- | --- | --- |
| `nonce` | The `nonce` parameter of `/authorize` (at most 1 KiB; repeated is `invalid_request`) | The request, the code, the access and refresh tokens |
| `authTime` | `approve(who, id, { authTime })`; default: `session.authenticatedAt` when you pass the `Authenticated` that `consent()` answered; `null` when the time is [unknown](#an-unknown-authentication-time) | The code, the tokens |
| `amr` | `approve(…, { amr: ['pwd', 'otp'] })` (RFC 8176); anything but an array of strings is a `TypeError`, before the request is consumed | The code, the tokens |
| `acr` | `approve(…, { acr: 'urn:example:mfa' })` | The code, the tokens |
| `sid` | `approve(…, { sid })`; default: `session.id` when you pass the `Authenticated` that `consent()` answered (a bare user gives none). The OpenID Connect `sid`, what `@softistx/janus-oidc` puts in the ID Token | The code, the tokens (`approveDevice` takes it too) |

`authTime`, `acr` and `amr` also reach the [`accessTokens.claims` hook](jwt.md#custom-claims), so a JWT access token can carry `auth_time`, `acr` and `amr` (opt-in).

### An unknown authentication time

Leaving `authTime` out takes the session's `authenticatedAt`. When that is not
when the user proved who they are (a session opened from a sign-in elsewhere
that told you no time, say), pass `null`:

```ts
await oauth.approve(authenticated, requestId, { authTime: null });
```

The code and the tokens then carry no `authTime`, so no `auth_time` reaches the
ID Token, and the `tokenResponse` and `accessTokens.claims` hooks are given
none, on every refresh too. `approveDevice` takes it the same way. A request
that sent `max_age` requires `auth_time` (OpenID Connect Core §3.1.2.1), so
`approve` refuses it with an `OAuthError` of code
`unmet_authentication_requirements`: nothing is consumed, and you either
re-authenticate the user and approve with the new time, or `deny` with that
same code. `freshWithin` still reads the session's `authenticatedAt`.

A refresh keeps what the refresh token carries, so the new tokens state the
authentication they descend from. Absent means "not given": the keys are not
written as `null`. **They are optional on the store port**: an existing store
keeps working, and a store that persists them returns them as written (the
conformance suite checks the round trip). The grant record does not carry them:
a grant outlives the sign-ins that renew it.

```ts
await oauth.approve(authenticated, requestId, {
	amr: ['pwd', 'otp'],
	acr: 'urn:example:mfa',
});
```

## The `tokenResponse` hook

Adds fields to the token endpoint's JSON, for every grant: the code, the refresh token and, with `deviceAuthorization`, the device grant with `tokenExchange`, the [token exchange](token-exchange.md) grant and, with `clientCredentials`, the [client credentials](client-credentials.md) grant:

```ts
const oauth = createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	tokenResponse: async ({ tokens, client, user, scopes, grant, nonce, authTime }) => ({
		id_token: await signIdToken({ sub: user.id, aud: client.id, nonce, authTime, at: tokens.accessToken }),
	}),
});
```

The hook is given data (`OAuthTokenResponseContext`): `grantType` (an `OAuthClientGrantType`: `'authorization_code'`, `'refresh_token'`, `'urn:ietf:params:oauth:grant-type:device_code'` or `'urn:ietf:params:oauth:grant-type:token-exchange'` or `'client_credentials'`; a `switch` over it that is exhaustive must handle both URNs and `'client_credentials'`. `@softistx/janus-oidc` adds no `id_token` on the token exchange and client credentials grants, even with `openid`: a client-only token has no user to identify. `subjectType` is `'client'` for the latter and absent for every user token, and `userId` is then the client id), `tokens`
(`accessToken`, `refreshToken` (`string | null`: `null` when the client's `grantTypes` leaves out `refresh_token`, see [refresh](refresh-and-grants.md#a-clients-granttypes)), `expiresIn`, `scope`), `client` (without its
secret hash), `issuer` (the server's own: an ID Token hook compares it with the
issuer it signs for), `user`, `scopes`, `resource`, `grant`, `issuedAt`, and the
`nonce`, `authTime`, `amr`, `acr` and `sid` the record carries. It returns an object of
extra fields, or nothing.

- **It cannot set `access_token`, `token_type`, `expires_in`, `refresh_token` or
  `scope`** (`STANDARD_TOKEN_FIELDS`): returning one rejects with a `TypeError`
  naming it. The standard fields are written last, so they could not be
  overridden even by mistake.
- **A failure rejects.** The hook runs after the tokens are minted and before
  they are stored: a hook that throws, or returns a non-object, leaves no token
  stored; on a refresh the old refresh token stays usable. The authorization
  code of an `authorization_code` exchange is spent already. A `TypeError` or
  your error reaches your framework like a store failure, not an
  `invalid_grant`.
- A grant deleted in between, or a client that resolves to nothing, is
  `invalid_grant`. The client is read as the other endpoints read it: a
  metadata-document client whose stored record lapsed is fetched again, so a
  refresh keeps working after the record's lifetime. A document that cannot be
  fetched or is not valid is `invalid_client`; for `authorization_code` the code
  is already spent at that point.
- Keep it fast: it is in the path of every token request.

## `defaultResource`

```ts
createOAuthServer({ …, resources: { [mcpUrl]: { scopes } }, defaultResource: mcpUrl });
```

RFC 8707 asks every client to send `resource`; many do not. With
`defaultResource` (a key of `resources`, else a `TypeError` at wiring), a request
with no `resource` is for that one, at `/authorize` and at the token endpoint. A
`resource` the client sends is never replaced. Without it, a missing `resource`
is `invalid_target`, as before.
