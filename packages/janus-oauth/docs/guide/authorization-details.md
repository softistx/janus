# Authorization details (RFC 9396)

This page is for declaring the rich authorization requests a resource accepts
(`authorization_details`, "pay this amount to this account" rather than a scope),
letting a client opt in to them, asking for them at `/authorize` and `/par`,
showing them on the consent screen, and knowing what the parser and the
validator refuse.

> **Where details travel.** A client asks at `/authorize`, `/par` or the device
> endpoint; the user allows all of them or a subset; the code, the refresh
> token, the device flow and a [token exchange](token-exchange.md) can only
> narrow them; the token endpoint, a JWT access token, introspection and
> `principal.authorizationDetails` report what is left. Each step has a section
> below.

## The smallest declaration

A resource declares each type it accepts with a [Standard Schema](https://standardschema.dev)
(Zod, Valibot, ArkType, ...). A client then lists the types it may use.

```ts
import { createMemoryOAuthStore, createOAuthServer } from '@softistx/janus-oauth';
import { z } from 'zod';
import { auth } from './auth';

const payment = z.strictObject({
	type: z.literal('payment'),
	locations: z.array(z.string()).optional(),
	amount: z.number().positive(),
	currency: z.string().length(3),
});

const oauth = createOAuthServer({
	auth,
	store: createMemoryOAuthStore(),
	issuer: 'https://id.example.com',
	resources: {
		'https://api.example.com/pay': {
			scopes: ['read'],
			authorizationDetails: { payment: { schema: payment } },
		},
	},
});

oauth.authorizationDetailsTypes; // ['payment']

const created = await oauth.createClient({
	name: 'Bank app',
	redirectUris: ['https://app.example.com/callback'],
	authorizationDetailsTypes: ['payment'],
});
```

## Declaring a type

`resources[url].authorizationDetails` is an object of `{ [type]: { schema } }`.

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `resources[url].authorizationDetails` | `OAuthAuthorizationDetailTypes` | absent | The types a request for this resource may hold. Absent or `{}` declares none |
| `authorizationDetails[type].schema` | a Standard Schema | required | What a detail of that type must match. Its output replaces the detail the client sent |
| `resources[url].scopes` | `string[]` | required | May be `[]` only when the resource declares at least one type; a request then needs a detail |

```ts
import type {
	OAuthAuthorizationDetail,
	OAuthAuthorizationDetailType,
	OAuthAuthorizationDetailTypes,
	OAuthJsonValue,
} from '@softistx/janus-oauth';
```

```ts
type OAuthJsonValue =
	| string
	| number
	| boolean
	| null
	| readonly OAuthJsonValue[]
	| { readonly [key: string]: OAuthJsonValue };

interface OAuthAuthorizationDetail {
	readonly type: string; // 1 to 64 characters
	readonly locations?: readonly string[];
	readonly actions?: readonly string[];
	readonly datatypes?: readonly string[];
	readonly identifier?: string;
	readonly privileges?: readonly string[];
	readonly [field: string]: OAuthJsonValue | undefined;
}

interface OAuthAuthorizationDetailType {
	readonly schema: StandardSchemaV1;
}

type OAuthAuthorizationDetailTypes = Readonly<Record<string, OAuthAuthorizationDetailType>>;
```

A schema should keep the detail's `type` (use a literal): one that answers
anything but an object with the same `type` is a `TypeError`, since that is the
application's bug. A schema that throws is rethrown, never turned into a
refusal. A schema issue is `invalid_authorization_details`, and its description
counts the issues without quoting a value.

A bad declaration is a `TypeError` from `createOAuthServer`, before any request:

| Mistake | Message |
| --- | --- |
| `authorizationDetails` is not an object | `createOAuthServer: resources["<url>"].authorizationDetails must be an object of types` |
| a type name empty or over 64 characters | `createOAuthServer: resources["<url>"].authorizationDetails: a type name must be 1 to 64 characters` |
| a type without a Standard Schema | `createOAuthServer: resources["<url>"].authorizationDetails["<type>"].schema must be a Standard Schema` |
| no scope and no type | `createOAuthServer: resources["<url>"].scopes is empty: a request must ask for at least one scope, so list what the resource offers (or declare authorizationDetails types)` |

## What a request may hold

These are the limits the parser enforces on the `authorization_details`
parameter, a JSON array of objects. Every refusal is an `OAuthError` with the
code `invalid_authorization_details` (status 400); its description names a
shape, never a value the client sent.

| Limit | Value |
| --- | --- |
| Size at `/authorize` (it travels in a URL) | 4 KiB (4096 bytes) |
| Size at `/par` (a pushed request) | 8 KiB (8192 bytes) |
| Details in one request | 16 |
| Nesting depth of arrays and objects | 8 |
| Length of a detail's `type` | 1 to 64 characters |
| A key written twice in one object | refused, at any depth |
| A number | finite and within `Number.MAX_SAFE_INTEGER`; `1e400` or `12345678901234567890` is refused |
| `locations`, when present | exactly `[resource]`, the request's own resource: a token is for one resource |
| Repeated details | removed, compared by canonical form (keys sorted, arrays kept in order), keeping the first |

A detail whose `type` the resource does not declare, or the client did not list,
is refused too. The client list is never implied: absent or `[]` means the
client may use none.

## Asking for details and consenting

### The request

A client sends `authorization_details` (a JSON array) beside the usual
parameters, at `/authorize` or `/par`. Both read it in one place, so they
refuse the same things: `/authorize` redirects a refusal to the client's
redirect URI (once it is trusted), `/par` answers JSON.

```
GET /authorize?response_type=code&client_id=bank-app&redirect_uri=...&resource=https%3A%2F%2Fapi.example.com%2Fpay
  &authorization_details=%5B%7B%22type%22%3A%22payment%22%2C%22amount%22%3A12.5%2C%22currency%22%3A%22EUR%22%7D%5D
  &code_challenge=...&code_challenge_method=S256
```

- The parameter passes through the limits above, then each detail through the
  resource's type, the client's `authorizationDetailsTypes` and the type's
  schema. A detail is stored as the schema answered it.
- A request through `request_uri` carries what was pushed.
- **Scope is optional when a detail is given.** A request needs at least one
  scope or one detail; a resource may offer `scopes: []`. A request with
  neither is `invalid_scope`.
- A server where no resource declares a type refuses the parameter with
  `invalid_request`: `authorization_details is not supported by this server`.
- **Prefer `/par`.** Details in a URL are not integrity protected: they land in
  logs, history and `Referer`, and the 4 KiB cap applies. Make `/par` mandatory
  for the clients that use them with `requirePushedAuthorizationRequests`
  (see [Pushed authorization requests](par.md#requiring-it)).
- The device endpoint reads it too: see [The device flow](#the-device-flow).

### What the consent screen sees

`oauth.authorize()` and `oauth.request(id)` answer an `AuthorizationView` that
now always carries `authorizationDetails: readonly OAuthAuthorizationDetail[]`
(`[]` when the client asked for none). It is a copy: changing it changes
nothing stored.

```ts
const view = await oauth.authorize(params);
// show view.scopes AND every one of view.authorizationDetails
```

**Render every detail.** `approve` allows all of them by default (in GraphQL,
`approveOAuthRequest` too, unless it gets an [`authorizationDetails`
selection](#graphql)), so a screen
that shows only the scopes approves a payment the user never saw. A detail is
data of the type you declared: render it with the application's own wording
(the amount, the payee), not as raw JSON.

### How approve narrows

```ts
await oauth.approve(user, view.requestId, {
	scopes: ['read'],
	authorizationDetails: [view.authorizationDetails[0]], // only the first
});
```

| `authorizationDetails` | Result |
| --- | --- |
| absent | all the details asked |
| a subset | those, in the request's order; a copy with its keys reordered is the same detail (canonical form) |
| `[]` | none; the grant is stored with no field |
| a detail not asked for, or one changed (another `amount`) | `invalid_authorization_details`: `a detail was not asked for: a user may allow fewer details, never more or other ones`; the request stays pending |
| not an array | `TypeError` |

A consent whose request asked for no details keeps the standing grant's details and revokes nothing: a user drops standing details only through grant revocation (`oauth.grants.revoke`). One exception, with a store that has the [undo capability](store.md#undoing-an-approval-optional-capability): when several writes in a row keep changing the grant under `approve`, it inherits none of them and sweeps the grant's tokens.

A consent needs at least one scope or one detail: allowing neither is
`invalid_scope` (`allow at least one scope or authorization detail, or deny the
request`), and the request stays pending. To refuse, `deny`.

Only fewer is allowed: an application that wants to add something (the account
the user picked) cannot yet; that is on the [roadmap](../roadmap.md).

### The grant

The code and the grant hold the allowed details. A grant is one per user, client
and resource, and a consent **replaces** its details as it replaces its scopes:
a re-consent that leaves out a detail the standing grant holds (or changes one)
revokes the grant's tokens first, then opens it again. A second payment consent
therefore closes the first one's tokens. The exception is a request that asked
for no details: the standing grant's are then kept and nothing is revoked,
whether the approval omits `authorizationDetails` or passes `[]`.

### A store that drops them

After a write that carries details (a request, a grant), or replaces details a
grant held, the server reads the record once and throws a `TypeError` naming the
store's class (never a value) when the details did not come back: a store that
lost them would turn a one-payment grant into a wider one. The token endpoint
checks the same way: the access and refresh tokens it stores (a code is not
read back: the `codes.authorizationDetailsRoundTrip` conformance case holds the
store to keeping its details).

## The token endpoint

`authorization_details` at `/token` (code grant) may only **narrow**: each
element must be, in canonical form, one of the details the code holds that the
grant still allows (RFC 9396 section 6.1). Omitted, the token gets all of them.

Before the code is consumed, the parameter goes through the same validation as
at `/authorize` for the request's `resource` (declared type, `locations`, the
type's schema and its output). A malformed, undeclared or schema-invalid
parameter is refused and the code stays usable. A well-formed parameter that is
**not a subset** is refused after the code was consumed: the code is spent, so
the client starts a new authorization.

```http
POST /token
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code&code=...&redirect_uri=...&client_id=client-1
&resource=https%3A%2F%2Fapi.example.test%2Fmcp&code_verifier=...
&authorization_details=%5B%7B%22type%22%3A%22account%22%2C%22identifier%22%3A%22acc-1%22%7D%5D
```

The code held `payment` and `account`; the token keeps `account`:

```json
{
  "access_token": "...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "refresh_token": "...",
  "authorization_details": [{ "type": "account", "identifier": "acc-1" }]
}
```

The same claim in a JWT access token (`accessTokens: { format: 'jwt' }`), and
the introspection answer:

```json
{ "iss": "https://id.example.test", "aud": "https://api.example.test/mcp",
  "authorization_details": [{ "type": "account", "identifier": "acc-1" }] }
```

```json
{ "active": true, "client_id": "client-1",
  "authorization_details": [{ "type": "account", "identifier": "acc-1" }] }
```

A token is live while the grant still allows a scope **or** a detail. A code
with details and no scopes exchanges; details the grant no longer allows are
dropped from the token, and a code with nothing left is `invalid_grant`.

The answer carries `authorization_details` (RFC 9396 section 7) only when the
token holds some. It is a standard token field, so the `tokenResponse` hook
cannot set it; the hook's context gains a required `authorizationDetails` copy.

### Refresh

The refresh grant takes the same parameter (RFC 9396 section 6.2) and may only
narrow: each element must be one of the details the refresh token holds that
the grant still allows. Only the new **access** token narrows; the rotated
refresh token keeps the whole standing set, as it does for `scope`, so the
client can ask for the rest later. A refresh token is read, not spent, while the
parameter is checked: a malformed, undeclared, schema-invalid or non-subset
value is refused with `invalid_authorization_details` and the token stays
usable.

```http
POST /token

grant_type=refresh_token&refresh_token=...&client_id=client-1
&authorization_details=%5B%7B%22type%22%3A%22account%22%2C%22identifier%22%3A%22acc-1%22%7D%5D
```

The refresh token held `payment` and `account`: the answer's
`authorization_details` is `[{ "type": "account", "identifier": "acc-1" }]`,
and the next refresh without the parameter gets both again. A re-consent that
dropped `payment` from the grant removes it from every later token, and asking
for it is refused.

## Token exchange

A [token exchange](token-exchange.md) (RFC 8693) never takes `authorization_details`: a request that sends it is `invalid_request`. The new token **inherits** the subject token's live details when it stays on the subject's own resource, and the policy may **narrow** them. Aimed at another resource, it **drops** them: a transaction-scoped token is never re-targeted at an API the policy did not reason about.

```ts
import type { OAuthTokenExchangeOptions } from '@softistx/janus-oauth';

const tokenExchange: OAuthTokenExchangeOptions = {
	policy({ clientId, subject, authorizationDetails }) {
		if (clientId !== 'payments-service' || subject.clientId !== 'web-app') return null;
		return {
			mode: 'delegation',
			// keep the payments, drop every other type
			authorizationDetails: authorizationDetails.filter((d) => d.type === 'payment'),
		};
	},
};
```

- `context.subject.authorizationDetails` is what the subject token holds now (`[]` for none); `context.authorizationDetails` is what the new token would inherit: the same list on the subject's resource, `[]` on another.
- The answer's `authorizationDetails` can only narrow: each element must be one of the context's, compared canonically. `[]` drops them all, absent keeps them. A detail the context did not hold is a `TypeError` (your wiring is wrong, not the request).
- A subject token that holds details and no scope exchanges for the same resource: the new token holds the details and no scope (`scope` is `''`). A re-target of such a token is `invalid_scope`, since nothing is left to carry.
- The exchanging client's `authorizationDetailsTypes` is not consulted: the policy is the gate.

## The device flow

The device authorization endpoint (`POST /device_authorization`, `oauth.authorizeDevice()`) reads `authorization_details` as `/par` does, since the body is not a URL: at most 8 KiB, the resource's types, the client's `authorizationDetailsTypes` and the type's schema, with the same refusals (`invalid_authorization_details`, status 400, JSON). A request needs at least one scope or one detail. The details are stored on the device authorization.

```http
POST /device_authorization
Content-Type: application/x-www-form-urlencoded

client_id=bank-cli&resource=https%3A%2F%2Fapi.example.com%2Fpay
  &authorization_details=%5B%7B%22type%22%3A%22payment%22%2C%22amount%22%3A12.5%2C%22currency%22%3A%22EUR%22%7D%5D
```

The verification page sees them, like a consent screen. The user approves on **another device**, away from the one that asked, so show every detail there.

```ts
const view = await oauth.deviceRequest(userCode);
// show view.scopes AND every one of view.authorizationDetails ([] when none were asked)

// All of them (the default), or a subset, element by element and compared canonically:
await oauth.approveDevice(user, userCode, {
	authorizationDetails: view.authorizationDetails.filter((d) => d.type === 'payment'),
});
```

- **A subset, never more.** `approveDevice` takes `authorizationDetails` with the rules of `approve`: a detail that was not asked for is `invalid_authorization_details`, and the code stays pending. No scope and no detail is `invalid_scope`.
- **The grant is replaced**, as for `approve`: the new consent's details replace the standing grant's, and leaving one out revokes the grant's tokens first. One exception, the same for `approve` and `approveDevice`: a request that asked for no details keeps the standing grant's details and revokes nothing, whether the approval omits `authorizationDetails` or passes `[]`.
- **The token carries what was approved**, intersected with the grant on every use: the `/token` answer for `device_code` has `authorization_details`, a JWT access token the claim, and introspection reports them.
- A store that drops the details of a device authorization is a `TypeError`, checked with one read after the insert.

## GraphQL

`oauthRequest` and `oauthDeviceRequest` return `authorizationDetails`: the validated details as one JSON array string (`null` when none were asked). The package defines no JSON scalar, so it cannot collide with the one your schema declares. `approveOAuthDeviceRequest` takes `authorizationDetails: String`, a JSON array string of the elements to allow, taken from the view; omit it or pass `null` for all of them.

```graphql
query { oauthDeviceRequest(userCode: "bcdf-ghjk") { scopes { name } authorizationDetails } }
mutation ($details: String) {
	approveOAuthDeviceRequest(userCode: "bcdf-ghjk", scopes: [], authorizationDetails: $details)
}
```

- A detail that was not asked for is `NOT_FOUND`, as an unasked scope (every miss answers alike). A selection that is not a JSON array of objects, or that breaks the limits of every other input (8 KiB, 16 details, 8 levels, no repeated key, numbers in the safe range), is `BAD_USER_INPUT` naming the shape, never a value.
- **`scopes: []`** with no detail selected (no `authorizationDetails`, or `"[]"`) is `BAD_USER_INPUT` before the code is looked up, whatever the code, so it cannot tell a live code from a dead one. A request that asked only for details is approved by omitting `scopes`, or with `scopes: []` and a non-empty selection. Anything `approveDevice` refuses after the lookup is `NOT_FOUND`.
- On the consent screen, `oauthRequest(id: "…") { scopes { name } authorizationDetails }` returns the same string. `approveOAuthRequest` takes the same `authorizationDetails: String` selection (the server's `approve({ authorizationDetails })`): omit it or pass `null` to allow all, `"[]"` to allow none, or a JSON array of elements taken from `oauthRequest`. The grant keeps exactly the approved details. A detail the request did not ask for (or one that was changed), and a request that asked for none, answer `BAD_USER_INPUT` (the request is the viewer's own, so, as for an unasked scope, nothing is hidden), and the request stays pending. The size and shape limits are the device mutation's.
- **What was granted.** `OAuthGrantView.authorizationDetails` (and `OAuthClientGrantView`, from `grants.listForClient` and `grants.listBound`) is the details the last consent kept, `[]` for none, a copy. The GraphQL `OAuthConnectedApp.authorizationDetails` is the same as a JSON array string, `null` for none: render it on a connected applications screen. When the stored details cannot be read, `grants.list` answers `[]` with `detailsUnreadable: true` (GraphQL `OAuthConnectedApp.detailsUnreadable`): that is not "none", so say it and offer to revoke ([grants](refresh-and-grants.md#grants-what-the-user-allowed)). `listForClient` and `listBound` mark such a grant the same way.

```graphql
mutation ($details: String) {
	approveOAuthRequest(id: "…", authorizationDetails: $details) { redirectTo }
}
query { connectedApps { id authorizationDetails } }
```

## JWT, introspection and the resource

- A JWT access token carries the `authorization_details` claim (section 9.1).
  The claim is reserved: the `accessTokenClaims` hook cannot return it, and its
  context gains a required `authorizationDetails` copy.
- Introspection answers `authorization_details` (section 9.2) for an active
  token that holds some, and leaves it out otherwise.
- `oauth.authenticateRequest()` and `bearerCaller` give
  `principal.authorizationDetails` / `caller.authorizationDetails`: a required
  array, `[]` when none, `[]` for an API key. The resource decides what a
  detail allows; the package only carries it.

```ts
const result = await oauth.authenticateRequest(request, { resource });
if ('ok' in result) {
  const payments = result.ok.authorizationDetails.filter((d) => d.type === 'payment');
  // the resource decides what a detail allows
}
```

- **The JWT claim shows the client the details**: anyone who holds the token
  can read `authorization_details`. Keep a detail to what the holder may know.

## Revocation

A token's details live and die with its grant, so everything that revokes the
grant (the user revoking the application, `oauth.grants.revoke`, `revokeAll`,
`revokeForClient`, a replayed code) closes every token that holds them.

A re-consent that leaves out a detail the grant held (or changes one) revokes
the grant's tokens before it opens the grant again, see [The grant](#the-grant).
Tokens are also checked against the grant on every use, so a detail the grant no
longer allows is never reported, and a token left with no scope and no detail is
not live: introspection answers `active: false`.

```ts
await oauth.grants.revoke(user, grantId); // every token holding the payment stops working
```

## Registering a client for types

`oauth.createClient({ authorizationDetailsTypes })` stores the list on the
client record (without repeats; an absent or empty list leaves the field out).
Each type must be declared by a resource, else `createClient` is a `TypeError`.
See [Client registration](registration.md#authorization-details-types).

## What the server announces

When at least one resource declares a type, the authorization server metadata
gains `authorization_details_types_supported`: every declared type, sorted,
without repeats. It is absent otherwise. `oauth.authorizationDetailsTypes` reads
the same list. See [Endpoints and MCP](endpoints.md#metadata-and-the-issuer).

## Refusals

At `/authorize` and `/par`, besides the parser's and validator's:

| Code | Message | Cause |
| --- | --- | --- |
| `invalid_request` | `authorization_details is not supported by this server` | no resource declares a type |
| `invalid_authorization_details` | `authorization_details is repeated` | the parameter sent twice |
| `invalid_scope` | `scope or authorization_details is required: ask for at least one scope this resource offers, or an authorization detail` | neither, on a resource that declares types |
| `invalid_authorization_details` | `a detail was not asked for: a user may allow fewer details, never more or other ones` | `approve` |
| `invalid_scope` | `allow at least one scope or authorization detail, or deny the request` | `approve` allows nothing |

At `/token`:

| Code | Message | Cause |
| --- | --- | --- |
| `invalid_request` | `authorization_details is not supported by this server` | no resource declares a type |
| `invalid_authorization_details` | `authorization_details must be a subset of what the code carries` | an element the code does not hold |
| `invalid_grant` | `the grant no longer allows any scope or authorization detail of this code` | nothing left to issue |

Every message a consumer can see, with its cause, is in
[Troubleshooting](../troubleshooting.md#authorization-details-rfc-9396).
