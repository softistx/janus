# Authorization details (RFC 9396)

This page is for declaring the rich authorization requests a resource accepts
(`authorization_details`, "pay this amount to this account" rather than a scope),
letting a client opt in to them, and knowing what the parser and the validator
refuse.

> **Not used by the flow yet.** This release exposes the declaration, the
> metadata, the client opt-in and the [store](store.md#authorization-details)
> that will keep the details, with the parsing and validation rules below.
> `/authorize`, `/par`, the consent step, the grant, the tokens, introspection,
> the device flow and token exchange do not read `authorization_details` yet: a
> declared type changes the server metadata and the client record, nothing
> else. Each lands in a later release; see the [roadmap](../roadmap.md).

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
| `resources[url].scopes` | `string[]` | required | May be `[]` only when the resource declares at least one type |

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
| Size at `/par`, the device endpoint and `/token` | 8 KiB (8192 bytes) |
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

Every message a consumer can see, with its cause, is in
[Troubleshooting](../troubleshooting.md#authorization-details-rfc-9396).
