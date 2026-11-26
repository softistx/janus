# API keys

This page is for letting signed-in users create, list and revoke personal API
keys from a GraphQL API, optionally bound to an object such as a workspace: the
schema, the wiring, the lifetimes, who may do what, the secret, the step-up,
paging, the limits and the errors. It is opt-in: nothing here is declared by
`janusTypeDefs`, and a server without API keys imports none of it.

What a key is, how a request is signed by one, its prefix, `maxActive`,
`freshWithin` and how binding works are
[`@softistx/janus`'s API keys](https://github.com/softistx/janus/blob/develop/packages/janus/README.md).
This package puts `auth.apiKeys.create`, `list`, `listBound` and `revoke` in the
schema. Binding keys needs `@softistx/janus` with bound API keys
(`apiKeys.listBound`) and a store that supports it.

## The schema

```ts
import {
	apiKeysResolvers,
	apiKeysTypeDefs,
	can,
	type JanusContext,
	janusMaskError,
	janusTypeDefs,
	useJanus,
} from '@softistx/janus-graphql';
import { createSchema, createYoga, type YogaInitialContext } from 'graphql-yoga';

// The context the hooks read: each hook is a method, so `ctx` takes your type.
type Context = YogaInitialContext & JanusContext<typeof auth, typeof access>;

const typeDefs = /* GraphQL */ `
	type Query { hello: String! }
	type Mutation { noop: Boolean }
`;

const schema = createSchema({
	typeDefs: [janusTypeDefs, apiKeysTypeDefs, typeDefs],
	resolvers: {
		...apiKeysResolvers({
			auth, // janus({ …, apiKeys: { store, prefix, lifetimes: ['30d', '90d', '365d'], maxActive } })
			lifetimes: { days: [30, 90, 365], default: 90 },
			bound: (asked) => (asked === null ? null : { type: 'workspace', id: asked }),
			authorize: {
				create: ({ bound }, ctx: Context) => bound !== null && can(ctx, 'member', bound),
				list: ({ bound, every }, ctx: Context) =>
					bound !== null && can(ctx, every ? 'owner' : 'member', bound),
				revoke: ({ bound, own }, ctx: Context) =>
					own === true || (bound !== null && can(ctx, 'owner', bound)),
			},
		}),
	},
});

createYoga({ schema, plugins: [useJanus({ auth, access })], maskedErrors: { maskError: janusMaskError() } });
```

`apiKeysTypeDefs` `extend`s your `Query` and `Mutation` and needs
`janusTypeDefs` (the three directives). The same text ships as
`graphql/janus-api-keys.graphqls`. `apiKeysResolvers()` answers a map with
`Query` and `Mutation` keys: spread it into your resolvers, or merge it
(`mergeResolvers`) when you declare your own `Query`. Timestamps are ISO-8601 `String`s.

| Field | Who | What |
| --- | --- | --- |
| `apiKeys(boundTo?, limit?, after?)` | A signed-in user `authorize.list` lets list | The user's own keys (standing, revoked and expired), oldest first |
| `boundApiKeys(boundTo?, limit?, after?)` | as above | Every key bound to the object, whoever holds it |
| `apiKeyLifetimes` | A signed-in user | `{ days, default }`: what `createApiKey` offers |
| `createApiKey(name, lifetimeDays?, scopes?, boundTo?)` | A signed-in user `authorize.create` lets create | Creates a key and answers its `secret` once |
| `revokeApiKey(id, boundTo?)` | A signed-in user `authorize.revoke` lets revoke | Revokes a key and answers it |

Every field is `@authenticated`. An API key's owner is a signed-in user too
under `useJanus({ apiKey: true })`, except to create a key (see
[the step-up](#the-step-up-and-the-e-mail)).

```graphql
mutation {
  createApiKey(name: "CI", lifetimeDays: 90, scopes: ["deploy:read"], boundTo: "acme") {
    secret
    apiKey { id prefix status expiresAt bound { type id } }
  }
}
```

## Options

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `auth` | what `janus()` answered | required | Its instance needs `apiKeys` |
| `lifetimes` | `ApiKeyLifetimes` | required | The lifetimes `createApiKey` offers, in days, and the default |
| `authorize` | `ApiKeysAuthorize` | required | Who may create, list and revoke: `{ create, list, revoke }` |
| `bound` | `(asked, ctx) => ApiKeyBound \| null` | absent | The object a call is about; absent, keys are never bound |

```ts
import type {
	ApiKeyCreateSubject,
	ApiKeyLifetimes,
	ApiKeyListSubject,
	ApiKeyRevokeSubject,
	ApiKeySubjectBase,
	ApiKeysAuth,
	ApiKeysAuthorize,
	ApiKeysResolvers,
	ApiKeysResolversOptions,
} from '@softistx/janus-graphql';
```

`ApiKeysResolversOptions<A extends ApiKeysAuth>` is the options, `ApiKeysAuth`
the part of the `janus()` instance these resolvers read (`apiKeys.create`,
`list`, `listBound`, `revoke`), and `ApiKeysResolvers` the map.

## Lifetimes

`lifetimes.days` are the choices, in whole days, and `lifetimes.default` the one
`createApiKey` takes when `lifetimeDays` is absent. Each day count must be one of
the lifetimes `janus({ apiKeys: { lifetimes } })` configures (`'30d'` for `30`),
else the core refuses the key with `API_KEY_INVALID`.

```ts
export interface ApiKeyLifetimes {
	readonly days: readonly [number, ...number[]];
	readonly default: number;
}
```

```graphql
query { apiKeyLifetimes { days default } } # { days: [30, 90, 365], default: 90 }
mutation { createApiKey(name: "CI") { apiKey { expiresAt } secret } }           # 90 days
mutation { createApiKey(name: "CI", lifetimeDays: 7) { secret } }               # BAD_USER_INPUT, field: lifetimeDays
```

A `lifetimeDays` outside `days` is `BAD_USER_INPUT`
(`lifetimeDays must be one of 30, 90, 365`, `extensions.field: 'lifetimeDays'`),
checked before `authorize` is asked.

## Who may do what: `authorize`

The core authorises nobody, so `authorize` is required, with its three hooks,
and is the only guard. A hook answers `true` to let the call through; `false`
answers `NOT_FOUND`, so an object's existence is not revealed; a thrown
`GraphQLError` is answered as it is (a step-up from `requireFresh()`, or
`denial('FORBIDDEN')` for a scope beyond the caller's role).

```ts
export interface ApiKeysAuthorize {
	readonly create: (subject: ApiKeyCreateSubject, ctx: Context) => boolean | Promise<boolean>;
	readonly list: (subject: ApiKeyListSubject, ctx: Context) => boolean | Promise<boolean>;
	readonly revoke: (subject: ApiKeyRevokeSubject, ctx: Context) => boolean | Promise<boolean>;
}
```

Every subject carries `user` (the signed-in user, an API key's owner included)
and `bound` (the object `bound(...)` answered, or `null`). Then:

| Hook | Extra fields | Holds |
| --- | --- | --- |
| `create` | `input` | `{ name, lifetimeDays, scopes }`: the lifetime asked for or the default, and `scopes` as asked, `null` for an unscoped key |
| `list` | `every`, `page` | `every` is `false` for `apiKeys`, `true` for `boundApiKeys`; `page` is the `limit` and `after` the query gave (only those present) |
| `revoke` | `key?`, `own?` | The stored key, read before `authorize` runs, and whether it is the user's own; both absent when the id names no key the call may reach |

Refuse the scopes the caller may not grant in `create`:

```ts
authorize: {
	create: async ({ bound, input }, ctx: Context) => {
		if (bound === null || !(await can(ctx, 'member', bound))) return false;
		if (input.scopes?.some((scope) => scope.startsWith('admin:'))) {
			throw denial('FORBIDDEN'); // a thrown GraphQLError is answered as it is
		}
		return true;
	},
	// …
},
```

(`denial` is exported from `@softistx/janus-graphql`.)

`false` is `NOT_FOUND` for all three. For `revoke`, an id that names no key the
call may reach is also `NOT_FOUND`, the same answer a refusal gives. The hook is
still asked, on the user and `bound` and without a `key`, so a known and an
unknown id take the same path. Its answer is ignored and so is any error it
throws except a `GraphQLError` (a step-up, say), which is answered as it is. A
hook that reads `subject.key` need not guard against this.

Type a standalone guard with the exported `ApiKeyCreateSubject`,
`ApiKeyListSubject` and `ApiKeyRevokeSubject`.

## Binding keys to an object: `bound`

An application that gives each key one object to act in (a workspace, an
account) passes `bound(boundTo, ctx)`. `boundTo` is the field's `boundTo`
argument, or `null` when absent, and the context may name the object instead
(a header, the route). Answer `{ type, id }`, or `null` for no object.

```ts
bound: (asked, ctx: Context) => {
	const id = asked ?? ctx.request?.headers.get('x-workspace') ?? null;
	return id === null ? null : { type: 'workspace', id };
},
```

- An answer of `null` with no `boundTo` asked: the call is about the user's
  **unbound** keys, and `subject.bound` is `null`.
- A `boundTo` that is asked and answered `null` is `NOT_FOUND`.
- Without a `bound` hook, keys are never bound, and any `boundTo` is
  `NOT_FOUND`.
- A `GraphQLError` thrown by the hook is answered as it is.

`boundTo` is 1 to 200 characters, else `BAD_USER_INPUT` (`field: 'boundTo'`).

## Listing

`apiKeys` is the user's own keys, standing, revoked and expired, oldest first. When
the application binds keys, only those bound to the call's object (the unbound
ones when the call names none). `boundApiKeys` is every key bound to the
object, whoever holds it: the owner's view. It needs an object, so a call
without one is `NOT_FOUND`, and `authorize.list` is asked with `every: true`.

```graphql
query {
  apiKeys(boundTo: "acme", limit: 20) {
    items { id name prefix status scopes createdAt expiresAt lastUsedAt }
    nextCursor
  }
  boundApiKeys(boundTo: "acme") { items { id userId name status } nextCursor }
}
```

`limit` is a positive integer, 20 by default and at most 100 (a larger value is
read as 100); `after` is the previous page's `nextCursor`. Pages are oldest
first. `nextCursor` is `null` on the last page. A list of the user's keys
bound to an object is one call of the core, `apiKeys.list(user, { bound })`:
a store with `listUserBoundApiKeys` (the Mongo, Drizzle and memory stores)
answers it in one read, and any other store has the core read the user's keys
100 at a time, revoked and expired included, until the page fills. Each
`revokeApiKey` reads the key once before the revoke and once after
(`apiKeys.get`). A `limit` that is not a
positive integer is `BAD_USER_INPUT`; a malformed `after` is `INVALID_CURSOR`.

`JanusApiKey.status` is `ACTIVE`, `REVOKED` or `EXPIRED`, read at the request's
time (`useJanus({ clock })`): revoked wins over expired. `expiresAt` is when the
key stops working; `lastUsedAt` is `null` until the key is first used, and moves
at most once per throttle window; `revokedAt` is `null` while the key stands.
`prefix` is the start of the token, enough to recognise the key and not to use it.

## Creating a key: the secret once

`createApiKey` answers `{ apiKey, secret }`. The `secret` is the whole token,
answered **once** and never stored: a lost secret is a new key. The response is
`Cache-Control: no-store` (through `useJanus()`'s `onResponse`, so over HTTP
through Yoga), so no cache keeps it.

```ts
const response = await fetch('https://api.example.test/graphql', {
	method: 'POST',
	headers: { 'content-type': 'application/json', cookie: session },
	body: JSON.stringify({
		query: 'mutation ($b: ID) { createApiKey(name: "CI", boundTo: $b) { secret apiKey { id prefix } } }',
		variables: { b: 'acme' },
	}),
});
// response.headers.get('cache-control') === 'no-store'
```

| Argument | Type | Default | Effect |
| --- | --- | --- | --- |
| `name` | `String!` | required | The label, 1 to 100 characters once trimmed |
| `lifetimeDays` | `Int` | `lifetimes.default` | One of `lifetimes.days` |
| `scopes` | `[String!]` | `null` | What the key may do (`mcp:read`); absent, whatever its user may. Janus never enforces them: the application does, where it serves the key's requests |
| `boundTo` | `ID` | none | The object the key is bound to, through `bound` |

### The step-up and the e-mail

`createApiKey` is the core's `apiKeys.create`, so its rules are the core's:

- **A recent proof.** `STEP_UP_REQUIRED`, 403, unless the session proved who it
  is within `apiKeys.freshWithin`: sign in again or confirm a step-up, then send
  the request again (see [the step-up guide](step-up.md)).
- **Never by a key.** A request signed by an API key is always
  `STEP_UP_REQUIRED` on `createApiKey`: a key never creates a key.
- **A verified e-mail.** A user whose address was never verified is refused with
  `EMAIL_UNVERIFIED`, 403, on a type that holds an e-mail. Nothing is written.
- **A ceiling.** A user holding `maxActive` standing keys is refused with
  `API_KEY_LIMIT`, 409, `extensions.maxActive`.

## Revoking a key

`revokeApiKey(id, boundTo?)` revokes the signed-in user's own key, or, as
`authorize.revoke` allows, one bound to the call's object that belongs to
somebody else (`own` is `false`: an owner removing a leaked key). It answers the
key as stored after. Revoking a revoked key is not an error.

```graphql
mutation { revokeApiKey(id: "…", boundTo: "acme") { id status revokedAt } }
```

```ts
revoke: ({ bound, key, own }, ctx: Context) =>
	own === true || (bound !== null && key?.bound?.id === bound.id && can(ctx, 'owner', bound)),
```

An id that names neither is `NOT_FOUND` whatever `authorize` answers (see
[above](#who-may-do-what-authorize)).

## Limits

The arguments are checked before `authorize` or a store is asked, and refused as
`BAD_USER_INPUT`, 400, with the argument in `extensions.field`. They mirror
`@softistx/janus`'s own bounds.

| Argument | Maximum | `field` |
| --- | --- | --- |
| `name` | 100 characters, once trimmed | `name` |
| `scopes` | 32 scopes | `scopes` |
| each scope | 100 characters | `scopes` |
| `boundTo` | 1 to 200 characters | `boundTo` |
| `lifetimeDays` | one of `lifetimes.days` | `lifetimeDays` |

The package holds them as `API_KEY_LIMITS`
(`{ name: 100, scopes: 32, scope: 100, boundTo: 200 }`); it is not exported, so
a form repeats the numbers.

## Errors

| Code | Status | When |
| --- | --- | --- |
| `BAD_USER_INPUT` | 400 | A value over its maximum, a `lifetimeDays` outside `lifetimes.days`, an empty `boundTo`, or a `limit` that is not a positive integer; `extensions.field` names it |
| `NOT_FOUND` | 404 | An `authorize` hook answered `false`; a `boundTo` with no `bound` hook, or one the hook answers `null` for; `boundApiKeys` with no object; a `revokeApiKey` id that names no key the call may reach |
| `FORBIDDEN` | 403 | A hook threw `denial('FORBIDDEN')`, say for a scope beyond the caller's role |
| `UNAUTHENTICATED` | 401 | A guarded field with no signed-in user |
| `STEP_UP_REQUIRED` | 403 | `createApiKey` from a session older than `apiKeys.freshWithin`, and always from a request signed by a key |
| `EMAIL_UNVERIFIED` | 403 | `createApiKey` for an address never verified, on a type that holds an e-mail |
| `API_KEY_INVALID` | 400 | A name or scopes the core cannot keep, or a lifetime `lifetimes.days` offers but `janus({ apiKeys: { lifetimes } })` does not configure (then `extensions.field: "lifetimeDays"`); `extensions.field` names the argument |
| `USER_INACTIVE` | 403 | `createApiKey` for a deactivated user (`active: false` in the store) |
| `API_KEY_LIMIT` | 409 | The user holds the most standing keys; `extensions.maxActive` |
| `API_KEY_NOT_STANDING` | 409 | A core `updateOwned` or `rotateOwned` on a service key that is revoked, lapsed or already replaced (the core's service-key calls, for an application's own mutation) |
| `INVALID_CURSOR` | 400 | An `after` that is not a cursor `apiKeys` or `boundApiKeys` issued |

The core's refusals are rethrown as their `GraphQLError`, so `janusMaskError()`
answers the code and status (see [errors](errors.md)).

### Refused at wiring

`apiKeysResolvers()` throws a `TypeError` when it is called, before the server
starts:

| Message | Cause |
| --- | --- |
| `apiKeysResolvers(): auth has no apiKeys — give janus() \`apiKeys\`` | `janus()` was not given `apiKeys`, or `auth` is not what `janus()` answered |
| `apiKeysResolvers(): \`authorize\` needs \`create\`, \`list\` and \`revoke\` — the core authorises nobody, so say who may manage keys` | A hook is missing |
| `apiKeysResolvers(): \`bound\` must be a function of the asked id and the context` | `bound` is given and is not a function |
| `apiKeysResolvers(): lifetimes must list at least one lifetime in days — for example { days: [30, 90, 365], default: 90 }` | `lifetimes` absent or `days` empty |
| `apiKeysResolvers(): lifetimes.days must be positive whole numbers of days` | A day count is zero, negative or fractional |
| `apiKeysResolvers(): lifetimes.default must be one of lifetimes.days` | The default is not a choice |

See [Troubleshooting](../troubleshooting.md) for the fix of each.

## Traps

- **`authorize` is the only guard.** A signed-in user with an `authorize` that
  answers `true` can create keys; the core authorises nobody.
- **The secret is answered once.** Show it to the user at once; the server
  cannot recover it.
- **`scopes` are not enforced here.** They are stored and answered; the
  application checks them where it serves a key's requests.
