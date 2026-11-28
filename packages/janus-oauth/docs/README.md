# @softistx/janus-oauth — documentation

The [README](../README.md) shows the flow, the store and its test in one example each;
these pages give the detail.

| Page | Read it when |
| --- | --- |
| [An MCP server, end to end](guide/oauth.md) | You want the whole recipe in one page: store, server, endpoints, the MCP route, the consent GraphQL, the traps, `bearerCaller` and `mcpClientDefaults` |
| [Authorization](guide/authorization.md) | You wire `createOAuthServer()`: the options, the four steps, the errors, what is checked, and how the consent screen plugs in |
| [Refresh, revocation and grants](guide/refresh-and-grants.md) | You serve the `refresh_token` grant, revoke tokens (RFC 7009), build a "connected applications" screen, or bind a grant to one object (`bound`) |
| [Client registration](guide/registration.md) | You decide how clients become known: by hand, by metadata document URL (what the fetch refuses, caching) or by dynamic registration restricted to redirect URIs |
| [Endpoints and MCP](guide/endpoints.md) | You mount the fetch handlers (metadata, authorize, token, register, revoke), protect an MCP server with `protectedResource()`, or need the rate limits to put in front |
| [Device authorization (RFC 8628)](guide/device.md) | A client has no browser (a CLI, a TV): `deviceAuthorization`, the endpoint, polling, the verification page, throttling user-code guesses and the phishing rules |
| [Pushed authorization requests (RFC 9126)](guide/par.md) | A client should push its request to `/par` and send the user with a `request_uri` only: the option, the endpoint, a curl walkthrough, requiring it per server or client, one-time use and the errors |
| [DPoP (RFC 9449)](guide/dpop.md) | You want sender-constrained tokens: the `dpop` option, replay cache or nonce, a client that requires it, `dpop_jkt`, refresh rules, `authenticateRequest` and `protectedResource({ dpop })`, introspection, and the proof refusals |
| [Token exchange (RFC 8693)](guide/token-exchange.md) | A confidential service must act for a user with a narrower token of its own: `tokenExchange` and its policy, the client's `grantTypes`, the request, delegation or impersonation, `act`, DPoP, revocation, and every refusal |
| [Client credentials (RFC 6749 section 4.4)](guide/client-credentials.md) | A back end needs an access token of its own with no user: `clientCredentials`, the client's `allowedScopes` and `defaultScopes`, the request, the audience, DPoP, revocation, the hooks' `subjectType`, and every refusal |
| [Authorization details (RFC 9396)](guide/authorization-details.md) | A resource should accept rich authorization requests: declaring a type with a Standard Schema, the client opt-in, the request limits, the metadata. `/authorize`, `/par`, consent, the token endpoint, JWT access tokens and introspection read them; the refresh, device and token exchange grants narrow them, and every refusal is in one table |
| [Events](guide/events.md) | You want an audit trail or webhooks for OAuth activity: the `events` option, the nine event types, what they hold and never hold, a listener that fails, several issuers |
| [Client authentication](guide/client-authentication.md) | A back end needs `client_secret_basic`, you create a confidential client, or you protect `/introspect` |
| [OpenID Connect hooks](guide/openid-hooks.md) | You add `id_token` or other fields to the token answer, carry `nonce`, `authTime`, `amr` and `acr`, or set `defaultResource` |
| [GraphQL](guide/graphql.md) | You add the consent screen's and the connected-applications screen's API to a GraphQL server: the schema, `oauthResolvers()`, step-up, who may decide a request, and the admin variant |
| [Several issuers](guide/issuers.md) | One process serves several tenants, each with its own issuer, store and keys: `createOAuthIssuers()`, the cache, versions, the GraphQL function form, and the traps |
| [The store](guide/store.md) | You use `createMemoryOAuthStore()` or write an adapter for a database: the records, the rules, the atomic operations, a test |
| [Signing keys](guide/keys.md) | You rotate the keys that will sign JWT access tokens, serve their JWKS, or write a `SigningKeyStore` adapter |
| [JWT access tokens](guide/jwt.md) | You issue RFC 9068 access tokens: the option, the claims, narrowing scopes per token (opaque tokens too), serving the JWKS, introspection, verifying in the API and what an offline check misses |
| [Troubleshooting](troubleshooting.md) | You paste an error message into a search box: `invalid_target`, an issuer mismatch, a refused client metadata document, a wiring `TypeError` |
| [Roadmap](roadmap.md) | You want to know what is coming and what shipped |

## Words

| Word | Means | Not |
| --- | --- | --- |
| **subject token / actor token** | The two tokens of a token exchange: the user's access token the exchange acts on, and the token of the party that acts (the exchanging client's own, or none) | "parent token" |
| **delegation / impersonation** | The two modes a policy chooses: the new token carries `act` and names who acts, or it carries none and reads as the user's own | "on behalf of" |
| **DPoP proof / `jkt`** | The short-lived JWT a client signs per request with its private key (`DPoP` header), and the RFC 7638 thumbprint of its public key that a token is bound to (`cnf.jkt`, the record's `jkt`) | "DPoP token" (the token is bound; the proof is per request) |
| **pushed request / `request_uri`** | An authorization request a client sent to `/par`, kept for 60 s and named by a `request_uri` the user's browser carries to `/authorize`; it works once | "PAR token" |
| **client** | An application that asks a user for access: an `OAuthClientRecord`, known by its `client_id` | "app", "consumer" |
| **resource** | The protected API a token is for, named by its URL | "audience", "API" |
| **scope** | One permission a grant allows; a grant holds a set | "role" |
| **device code / user code** | The device grant's two codes: the secret the device polls with, and the short `BCDF-GHJK` the user types on another device | "PIN" |
| **authorization request** | A validated request waiting for the user's decision on a consent screen | "session", "flow" |
| **code** | The single-use value a client trades for tokens | "ticket" |
| **client metadata document** | The JSON document at a `client_id` that is an `https:` URL, naming the client and its redirect URIs | "client manifest" |
| **JWT access token** | An access token that is an RFC 9068 JWT signed with the current signing key; the store still holds its hash | "bearer JWT" |
| **signing key** | A key pair that signs tokens, `current`, `next` or `retired`: a `SigningKeyRecord`, known by its `kid` | "certificate" |
| **confidential client** | A client that holds a secret and sends it in a Basic header (`client_secret_basic`); the store keeps only the secret's hash | "private client" |
| **grant** | What one user allowed one client on one resource: an `OAuthGrantRecord`. Revoking it revokes its tokens | "consent", "authorization" |
| **rotation** | Exchanging a refresh token for a new pair; the old token is then spent | "refresh" |
| **replay / reuse** | A spent code (`replayed`) or a rotated refresh token (`reused`) presented again: the caller revokes the grant | "retry" |
