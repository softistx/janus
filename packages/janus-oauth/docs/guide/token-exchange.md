# Token exchange: delegated access tokens (RFC 8693)

A confidential service holds an access token a user gave to another client, and needs a narrower token of its own to call an API for that user. The token exchange grant trades the one for the other: the service authenticates, presents the user's token as the `subject_token`, your **policy** decides, and the server mints a new access token for the same user, issued to the service, that carries `act` (who acts) in the default *delegation* mode. This page covers turning it on, the request, the policy, what the new token holds, DPoP, revocation, and every refusal.

The grant is off until you set `tokenExchange` on the server **and** list the grant on a client. Nothing is implied: a server without the option answers `unsupported_grant_type`, and a client that does not list the URN answers `unauthorized_client`.

## The smallest setup

```ts
import {
	createMemoryOAuthStore,
	createOAuthServer,
	TOKEN_EXCHANGE_GRANT,
} from '@softistx/janus-oauth';

const oauth = createOAuthServer({
	auth, // your janus() instance
	store: createMemoryOAuthStore(), // tests only: use @softistx/janus-oauth-mongo in production
	issuer: 'https://id.example.com',
	resources: {
		'https://api.example.com/mcp': { scopes: ['read', 'write'] },
		'https://reports.example.com/api': { scopes: ['read'] },
	},
	tokenExchange: {
		// Decides each exchange: an answer allows it, `null` refuses it (access_denied).
		// Check the subject's client too: only tokens the web app issued may be exchanged.
		policy: ({ clientId, subject, resource }) =>
			clientId === 'reports-service' &&
			subject.clientId === 'web-app' &&
			resource === 'https://reports.example.com/api' &&
			subject.scopes.includes('read')
				? { mode: 'delegation', scopes: ['read'] }
				: null,
	},
});

// A confidential client that lists the grant. Its secret is answered once.
const { client, clientSecret } = await oauth.createClient({
	name: 'Reports service',
	redirectUris: [], // an exchange-only client needs none
	tokenEndpointAuthMethod: 'client_secret_basic',
	grantTypes: [TOKEN_EXCHANGE_GRANT],
});
```

The service then posts to the token endpoint, authenticating with `client_secret_basic`:

```ts
const response = await fetch('https://id.example.com/token', {
	method: 'POST',
	headers: {
		authorization: `Basic ${btoa(`${client.id}:${clientSecret}`)}`,
		'content-type': 'application/x-www-form-urlencoded',
	},
	body: new URLSearchParams({
		grant_type: TOKEN_EXCHANGE_GRANT,
		subject_token: usersAccessToken,
		subject_token_type: 'urn:ietf:params:oauth:token-type:access_token',
		resource: 'https://reports.example.com/api',
		scope: 'read',
	}),
});
// 200: { access_token, token_type: 'Bearer', expires_in, scope: 'read',
//        issued_token_type: 'urn:ietf:params:oauth:token-type:access_token' }
```

`oauth.tokenExchange` is a `boolean` on the server: true when `tokenExchange` is set. It is a required member of `OAuthServer`, so a hand-built double must carry it.

The metadata document (RFC 8414) lists the grant in `grant_types_supported` only when `tokenExchange` is set. Through the server object, `oauth.exchange(params, credentials)` takes the same parameters and the decoded Basic credentials, and answers the same object.

## Turning it on

| Where | What | If it is missing or wrong |
| --- | --- | --- |
| `createOAuthServer({ tokenExchange: { policy } })` | The server offers the grant. `policy` is required | No `tokenExchange`: the grant answers `unsupported_grant_type`. A `tokenExchange` without a function `policy`: `TypeError: createOAuthServer: tokenExchange.policy must be a function` |
| `createClient({ grantTypes: [TOKEN_EXCHANGE_GRANT, …] })` | The client may use the grant. It is **never implied**, not even by an absent list | `unauthorized_client` at `/token` |
| `tokenEndpointAuthMethod: 'client_secret_basic'` | The client is confidential | `TypeError: createClient: the token exchange grant needs a confidential client (tokenEndpointAuthMethod: client_secret_basic)`; a stored public client is `invalid_client` at `/token` |
| `tokenExchange` on the server, for `createClient` | A client may list the grant only on a server that offers it | `TypeError: createClient: grantTypes lists the token exchange grant, which needs the server to offer it (the tokenExchange option of createOAuthServer)` |

A client's `grantTypes` may hold only the exchange URN (as above), or the URN beside the other grants. A list with none of `authorization_code`, the device URN and the exchange URN is still refused.

**Dynamic registration and metadata documents refuse the URN.** An anonymous client must never be able to ask to exchange tokens, so `POST /register` (and `oauth.registerClient()`) answers `invalid_client_metadata` for a `grant_types` that holds it, and a client metadata document that holds it is refused. Create the client yourself with `oauth.createClient()`, or `store.upsertClient()`; the type of the list is:

```ts
import { TOKEN_EXCHANGE_GRANT, type OAuthClientGrantType } from '@softistx/janus-oauth';

const grants: readonly OAuthClientGrantType[] = ['refresh_token', TOKEN_EXCHANGE_GRANT];
// OAuthClientGrantType: 'authorization_code' | 'refresh_token'
//   | 'urn:ietf:params:oauth:grant-type:device_code'
//   | 'urn:ietf:params:oauth:grant-type:token-exchange'
```

## The request

`POST /token`, form-encoded, the client authenticated with `Authorization: Basic`. Only this server's own **access tokens** are accepted, as subject and as actor: an ID token, a refresh token or a token from another issuer is refused.

| Parameter | Required | Effect |
| --- | --- | --- |
| `grant_type` | yes | `urn:ietf:params:oauth:grant-type:token-exchange` |
| `subject_token` | yes | A live access token of this server: the user's authority the exchange acts on. It may have been issued to **any** client |
| `subject_token_type` | yes | `urn:ietf:params:oauth:token-type:access_token`; the only type accepted |
| `actor_token`, `actor_token_type` | no | Both or neither. The token of the party that acts; it must have been issued to **the exchanging client**. Without it the client acts for itself |
| `requested_token_type` | no | When sent, must be the access-token URN, the only type issued |
| `resource` | no | One of the server's configured resources (RFC 8707). Absent: `audience`, else the subject token's resource |
| `audience` | no | Accepted only when it equals the URL of a configured resource, and equal to `resource` when both are sent |
| `scope` | no | Space-separated; every scope must be one the subject token holds **now**. Absent: all of them |

A repeated parameter is refused, as at every token endpoint. The answer is the usual token response plus `issued_token_type` (`OAuthTokenResponse.issued_token_type?: string`), always the access-token URN. `token_type` is `DPoP` when the request carried a proof ([DPoP](#dpop)). **There is never a `refresh_token`**: an exchange mints an access token alone and stores no refresh row, so a service that needs another token exchanges again.

## The policy

`tokenExchange.policy` is called once per request, after every check that needs no decision has passed, and before anything is minted. It gets data only, every value validated:

```ts
import type {
	OAuthAuthorizationDetail,
	OAuthTokenExchangeContext,
	OAuthTokenExchangeOptions,
	OAuthTokenExchangePolicy,
} from '@softistx/janus-oauth';

interface OAuthTokenExchangeContext {
	readonly clientId: string; // the authenticated exchanging client
	readonly subject: {
		readonly userId: string;
		readonly clientId: string; // the client the subject token was issued to
		readonly scopes: readonly string[]; // what the subject token holds now
		readonly authorizationDetails: readonly OAuthAuthorizationDetail[]; // RFC 9396; [] for none
		readonly resource: string;
	};
	readonly actor: { readonly userId?: string; readonly clientId: string } | null; // null: no actor_token
	readonly scopes: readonly string[]; // what the request asks for, after the ceilings below
	readonly resource: string; // the target
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[]; // what the new token inherits: the subject's on its own resource, [] on another
}

interface OAuthTokenExchangePolicy {
	readonly mode: 'delegation' | 'impersonation';
	readonly scopes?: readonly string[]; // can only narrow
	readonly authorizationDetails?: readonly OAuthAuthorizationDetail[]; // can only narrow; [] drops them all
}
```

| Answer | Effect |
| --- | --- |
| `{ mode: 'delegation' }` | The new token carries `act`: the user is still the subject, and the actor is named |
| `{ mode: 'impersonation' }` | No `act`: the token reads as the user's own. Use it only where you cannot tell the two apart anyway |
| `{ mode, scopes }` | The token holds the request's scopes **that are also in `scopes`**. It never widens; no scope and no detail left is `invalid_scope`. `scopes: []` on a subject that holds details mints a details-only token |
| `{ mode, authorizationDetails }` | The token holds the context's details **that are also in `authorizationDetails`** (compared canonically); `[]` drops them. A detail the context did not hold is a `TypeError`: `tokenExchange.policy answered an authorization detail the exchange does not hold: it can only narrow` |
| `null` | `access_denied`: `the token exchange policy refused this exchange` |
| anything else, or `scopes` that is not an array | `TypeError: tokenExchange.policy must answer { mode: 'delegation' | 'impersonation', scopes?, authorizationDetails? } or null`: your wiring is wrong, not the request |

The policy may be `async`. **Decide on the subject too.** The subject token may belong to any client, so a policy that checks only `clientId` lets the service exchange any user's token it can get hold of; `subject.clientId`, `subject.userId` and `subject.scopes` are there to be compared:

```ts
import type { OAuthTokenExchangeOptions } from '@softistx/janus-oauth';

const tokenExchange: OAuthTokenExchangeOptions = {
	async policy({ clientId, subject, actor, scopes, resource }) {
		if (clientId !== 'reports-service') return null;
		if (subject.clientId !== 'web-app') return null; // only tokens the web app issued
		if (resource !== 'https://reports.example.com/api') return null; // the exchange may re-target another configured resource
		if (actor !== null && !(await mayAct(actor.userId))) return null; // your own rule
		return { mode: 'delegation', scopes: scopes.filter((s) => s !== 'write') };
	},
};
```

**The exchange can re-target.** `resource` (or `audience`) may name any other resource the server is configured with, not only the subject token's, so a policy that lets the exchange through must also guard `resource` (and `scopes`): compare it to the target the service is meant to reach.

## What the new token holds

- **The ceilings.** Scopes are cut three times, and an empty result is `invalid_scope`. First by the subject token's **live** scopes: what its grant still allows, not what it was issued with, so a scope the user has since withdrawn is gone. Then by the request's `scope`. Then by the scopes the **target resource** offers (`resources[url].scopes`). The policy's `scopes` is the fourth cut. An exchange can only narrow.
- **Authorization details (RFC 9396).** The new token inherits the subject token's live details when it stays on the subject's resource, and the policy may narrow them; aimed at another resource it holds none. A subject token with details and no scope exchanges for its own resource and the new token holds no scope. A request that sends `authorization_details` is `invalid_request`. See [Authorization details](authorization-details.md#token-exchange).
- **The resource.** One resource, as above; an unknown one is `invalid_target`.
- **The lifetime.** `min(accessToken lifetime, the subject token's remaining life)`: the new token never outlives the token it came from. `expires_in` is that value. A subject token that lapses while the request is processed is `invalid_grant`.
- **No refresh token**, as above.
- **Where it lives.** The new token is stored under the **subject token's grant**, with its own `clientId` set to the exchanging client (and the policy-narrowed scopes). See [Revocation](#revocation).
- **The session.** The new token carries the subject token's `sid`, when it has one, so [`revokeSession`](refresh-and-grants.md#ending-a-session) ends it too. It is on the stored record only: no response or JWT claim gains it.

### The actor

`delegation` records who acts, in the token and in the store (`OAuthTokenActor`: `{ sub, clientId? }`):

| Request | `act` |
| --- | --- |
| No `actor_token` | `{ sub: <the client's id>, client_id: <the client's id> }`: the client acts for itself |
| An `actor_token` | `{ sub: <the actor token's user>, client_id: <the exchanging client> }` |
| `impersonation` | none |

The JWT carries it as the RFC 8693 `act` claim (with `accessTokens: { format: 'jwt' }`; see [JWT access tokens](jwt.md#delegated-tokens-act)). An opaque token has none to read: **introspection** answers `act: { sub, client_id? }` from the stored record for either format, and the resource side reads it from the same record.

At your API, `oauth.authenticate()` and `oauth.authenticateRequest()` give an `OAuthPrincipal` with an optional `actor`, and `bearerCaller` gives a `BearerCaller` with the same field. **`userId` is still the user**; audit and authorise the actor too:

```ts
import { bearerCaller } from '@softistx/janus-oauth';

const caller = await bearerCaller({ accounts, oauth, resource: mcp })(request);
if (caller instanceof Response) return caller;
if (caller.actor !== undefined) {
	// delegated: caller.userId is the user, caller.actor.sub the one acting, caller.actor.clientId the client
	audit.record({ user: caller.userId, actor: caller.actor.sub, client: caller.actor.clientId });
}
```

`actor` is absent for an API key and for a token the user's own client holds.

## DPoP

With [DPoP](dpop.md) on, the exchange reads one proof per request (it is a token request) and binds the **new** token to that proof's key, as at every grant; `token_type` is `DPoP`. A client with `dpopBoundAccessTokens`, or a server with `dpop: { required: true }`, refuses an exchange without a proof, before anything is minted.

**The proof is checked once, so it is the key of both tokens.** A DPoP-bound subject token needs a proof of its key, and so does a bound actor token; an unbound one needs none. A subject token and an actor token bound to **different keys** can therefore never be exchanged together: re-issue one of them under the other's key. Without a proof, a bound token is `invalid_grant`; with a proof of another key, `invalid_dpop_proof`.

## No chains

A token that is itself the product of an exchange cannot be the subject, nor the actor, of another: `invalid_grant`. This holds for a delegation token (it has an actor already) and for an impersonation one: an exchanged token is recognised by its `clientId`, the exchanging client's, which differs from the `clientId` of the grant it lives under. The policy never saw a chain it could reason about, so the server does not build one. The service exchanges the user's original token each time. One exception follows from that test: a client that exchanges a token from its own grant (`clientId` equal to the grant's) gets a token no different from the one it came from, so that one can be exchanged again. Scopes still only narrow and the lifetime stays capped.

## Revocation

The new token lives under the subject token's **grant**, so everything that revokes the grant revokes it: the user revoking the application, `oauth.grants.revoke`, `revokeAll`, a replayed code. It also closes when the exchanging client is revoked: `oauth.grants.revokeForClient(clientId)` sweeps the tokens a client holds by their own `clientId`, including the ones minted under another client's grant. A store written by hand must do the same in `revokeClientGrants` ([the store](store.md#delegated-tokens-and-the-actor)); the conformance case `grants.revokeClientForeign` checks it.

```ts
await oauth.grants.revokeForClient('reports-service'); // its delegated tokens stop working too
```

**What closes an exchanged token:**

- the subject's **grant** (the user revoking the application, `oauth.grants.revoke`, `revokeAll`, a replayed code), and a deactivated or deleted subject user;
- the **exchanging client's revocation**, `oauth.grants.revokeForClient(clientId)`, closes every token the client holds at that moment. A client deleted, or whose `grantTypes` lose the grant, while an exchange runs gets `invalid_grant` (`the exchanging client was deleted or lost the token exchange grant`) and the stored token is revoked.

**What does not close it.** The token runs to its capped expiry (it never outlives the subject token, and lasts at most `lifetimes.accessToken`) when only these happen: the subject **access token** itself is revoked (the grant stays), the **actor token's grant** is revoked, or the **actor user** is deactivated or deleted. `store.deleteClient` is a raw record delete and closes nothing: delete a client with `oauth.deleteClient(clientId)`, which removes the record first and then runs the `revokeForClient` sweep, so that an exchange in flight is refused (it re-reads the client after storing) or swept. To close the tokens of a client that only lost the grant from its `grantTypes`, update the client first, then call `revokeForClient(clientId)`. To end an exchanged token early, revoke the subject's grant or the exchanging client.

## janus-oidc

[`@softistx/janus-oidc`](https://github.com/softistx/janus/blob/develop/packages/janus-oidc/README.md) adds **no `id_token`** to an exchange answer, even when the new token's scopes include `openid`: the exchanging client never saw the user authenticate, and an ID token would pass for a sign-in. Userinfo says nothing of the actor.

## Refusals

Every refusal is an `OAuthError` before anything is minted or stored; `invalid_client` is a 401 with `WWW-Authenticate: Basic realm="oauth"`, the others a 400. As at every token endpoint, an `invalid_grant` reaches the client with one description (`the authorization grant is invalid, expired or revoked`); the descriptions below are what `onError` receives and what a direct `oauth.exchange()` throws.

| Cause | Code | Description |
| --- | --- | --- |
| The server has no `tokenExchange` | `unsupported_grant_type` | `the token exchange grant is not enabled on this server` |
| An unknown client or a wrong secret | `invalid_client` | `client authentication failed` |
| A confidential client with no Basic header | `invalid_client` | `client authentication is required: this client uses client_secret_basic` |
| A public client sending `client_id` in the body | `invalid_client` | `client authentication is required: only a confidential client (client_secret_basic) may do this` |
| The client does not list the grant | `unauthorized_client` | `this client is not registered for the token exchange grant` |
| `requested_token_type` is not the access-token URN | `invalid_request` | `requested_token_type must be urn:ietf:params:oauth:token-type:access_token` |
| No `subject_token` | `invalid_request` | `subject_token is required` |
| A token without its type, or the type without the token | `invalid_request` | `subject_token_type is given without subject_token` / `subject_token is given without subject_token_type` (and `actor_…`) |
| A token type other than the access-token URN | `invalid_request` | `subject_token_type must be urn:ietf:params:oauth:token-type:access_token` (and `actor_…`) |
| Subject token unknown, lapsed or revoked | `invalid_grant` | `the subject token is unknown, expired or revoked` |
| Subject token already delegated | `invalid_grant` | `the subject token is already delegated: it cannot be exchanged again` |
| Subject token already exchanged (impersonation too) | `invalid_grant` | `the subject token was itself exchanged: it cannot be exchanged again` |
| Actor token unknown, lapsed or revoked | `invalid_grant` | `the actor token is unknown, expired or revoked` |
| Actor token of another client | `invalid_grant` | `the actor token was not issued to the exchanging client` |
| Actor token already delegated | `invalid_grant` | `the actor token is already delegated: it cannot act again` |
| Actor token already exchanged (impersonation too) | `invalid_grant` | `the actor token was itself exchanged: it cannot act` |
| The exchanging client lost the grant during the request | `invalid_grant` | `the exchanging client was deleted or lost the token exchange grant` |
| A bound token, no proof | `invalid_grant` | `the subject token is bound to a DPoP key: send a proof of that key` (or `the actor token …`) |
| A bound token, a proof of another key | `invalid_dpop_proof` | `the proof is not from the key the subject token is bound to` (or `the actor token …`) |
| DPoP required, no proof | `invalid_dpop_proof` | `this server requires DPoP-bound access tokens: send a DPoP proof` / `this client requires …` |
| The subject token lapsed during the request | `invalid_grant` | `the subject token has lapsed` |
| `scope` asks for more than the subject token holds | `invalid_scope` | `scope asks for more than the subject token holds` |
| No scope left after the target's and the request's cuts | `invalid_scope` | `no scope is left: the target resource offers none of what the subject token holds and the request asks for` |
| The request sends `authorization_details` | `invalid_request` | `authorization_details is not accepted at token exchange: the new token inherits the subject token's, narrowed by the policy` |
| The policy answers `authorizationDetails` that is not a list of objects | `TypeError` | `tokenExchange.policy answered authorizationDetails that is not a list of objects` |
| The policy answers a detail the exchange does not hold | `TypeError` | `tokenExchange.policy answered an authorization detail the exchange does not hold: it can only narrow` |
| The policy keeps none of the scopes | `invalid_scope` | `the policy left no scope and no authorization detail` |
| The subject token came from the [client credentials grant](client-credentials.md) | `invalid_grant` | `the subject token belongs to a client, not a user: it cannot be exchanged` |
| The policy answered `null` | `access_denied` | `the token exchange policy refused this exchange` |
| Unknown `resource` or `audience` | `invalid_target` | `resource is not one this server issues tokens for` |
| `resource` and `audience` differ | `invalid_target` | `resource and audience name different targets` |
| `grant_types` holds the URN at `/register` | `invalid_client_metadata` | `grant_types: the token exchange grant is not offered to dynamically registered clients` |
| A metadata document holds the URN | `invalid_client` | the document is refused; its `ClientMetadataError` (`reason: 'invalid_document'`, on `error.cause`) says `grant_types: the token exchange grant is not offered to clients known by a metadata document` |

A refusal never echoes a token. Each is in [Troubleshooting](../troubleshooting.md#token-exchange) with its fix.

## Next

- [DPoP](dpop.md): the proof, its key and the nonce.
- [JWT access tokens](jwt.md): the `act` claim and introspection.
- [Refresh, revocation and grants](refresh-and-grants.md): revoking a grant or a client.
- [Client authentication](client-authentication.md): `client_secret_basic`.
