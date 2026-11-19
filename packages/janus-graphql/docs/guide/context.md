# The context

This page is for everything a resolver reads from `@softistx/janus`: the user and
the session on `ctx.janus`, the two helpers, and the types that make `ctx`
precise. For the directives that guard a field or a type, see
[directives](directives.md); for what a client receives when a request is
refused, see [errors](errors.md).

## Wiring

```ts
import { janusMaskError, janusTypeDefs, useJanus } from '@softistx/janus-graphql';
import { createSchema, createYoga } from 'graphql-yoga';

export const yoga = createYoga({
	schema: createSchema({ typeDefs: [janusTypeDefs, typeDefs], resolvers }),
	plugins: [useJanus({ auth, access })],
	maskedErrors: { maskError: janusMaskError() },
});
```

`useJanus()` does two things, and nothing else:

- **Every request's context gets `ctx.janus`**, built from `context.request`,
  the `Request` Yoga puts there — or, for an operation over graphql-ws,
  from the credential of the connection `janusConnection().onConnect`
  accepted, found through `ctx.extra`
  ([subscriptions over graphql-ws](subscriptions.md)).
- **Every schema the server is given has its directives applied**, once, by
  `applyJanusDirectives()`. A schema set later — a gateway reloading its
  supergraph — is applied too. The schema it made is remembered, so envelop
  calling the hook again with it does not loop.

`janusTypeDefs` must be among the type definitions: without it, the schema
does not build, since `@authenticated`, `@fresh` and `@permission` are not
declared.

| Option | What it does |
| --- | --- |
| `auth` | What `janus()` answered. Required |
| `access` | What `permissions()` answered: `ctx.janus.access`, what `can()` and `@permission` ask. Optional — and required once the schema uses `@permission` |
| `type` | A user type: a user of any other type is anonymous on this server, as `auth.authenticate(request, { type })` answers |
| `clock` | What `@fresh` and `requireFresh()` read the time from: the clock given to `janus()`, when it is not the system's — `fixedClock` in a spec. Absent, the system's |
| `loaders` | Per object type, `(id, ctx) => object \| null`: the object `@permission` checks when it reads an id alone — from `args`, or a parent field other than `id`. Required for a type with a `fromField` — see [directives](directives.md#reading-the-id) |
| `conditions` | Per object type, `(object, ctx) => its when()s' ctx`: what `@permission` passes as `{ ctx }` — see [directives](directives.md#conditions) |

## `ctx.janus`

```ts
import type { JanusContext } from '@softistx/janus-graphql';
import type { YogaInitialContext } from 'graphql-yoga';

type Context = YogaInitialContext & JanusContext<typeof auth, typeof access>;

const resolvers = {
	Query: {
		greeting: async (_: unknown, __: unknown, ctx: Context) => {
			const user = await ctx.janus.user(); // User<'patient', …> | User<'staff', …> | null
			return user === null ? 'Hello' : `Hello, ${user.type}`;
		},
		expires: async (_: unknown, __: unknown, ctx: Context) =>
			(await ctx.janus.session())?.expiresAt.toISOString() ?? null,
	},
};
```

| Member | What it answers |
| --- | --- |
| `user()` | The user the request belongs to, as a union narrowed by `user.type`, or `null` for an anonymous request |
| `session()` | The session it presented, or `null` |
| `access` | The `permissions()` instance, when `useJanus()` was given one |

**Lazy, and once per request.** `auth.authenticate(request)` runs the first
time `user()` or `session()` is asked, and both share its answer: a query
whose fields ask ten times costs one store call, and a query that asks
nothing — an introspection, a field no directive guards — costs none.

**An outage is not anonymous.** When a store cannot answer, `user()` rejects
with `STORE_FAILED` rather than answering `null`, and the client receives
`SERVICE_UNAVAILABLE`, 503 — see [errors](errors.md).

`authenticate` reads the request as it does anywhere: `Authorization:
Bearer`, then `X-Session-Token`, then the cookie. It renews a sliding session
in passing, and **`useJanus()` sends the renewed cookie back**, as
`@softistx/janus-hono`'s `session()` does:

| The request | The response |
| --- | --- |
| Presented the session cookie, and `authenticate` renewed it | `Set-Cookie` with the session's new `Expires` — once, for a batch of operations too |
| Presented the cookie, not yet due for renewal | No `Set-Cookie` |
| `Authorization: Bearer` or `X-Session-Token` | No `Set-Cookie`, renewed or not: the client never asked for a cookie, and reads the new expiry from `session().expiresAt` |
| Anonymous, or no field asked `user()` or `session()` | No `Set-Cookie`, and no store call |
| The store failed | No `Set-Cookie`: the response is the 503 |
| A mutation of yours already set the session cookie — a sign-in, a sign-out | Yours: the renewal never overwrites it |

The cookie is `auth.cookie.serialize(token, session)`, under the attributes
`janus({ cookie })` resolved. It is set in Yoga's `onResponse` hook:

- **A server on envelop alone** never calls it, and sends no renewed cookie.
- **An operation over graphql-ws** has no response per operation, so none is
  sent: the store holds the renewed session, but the browser keeps its
  cookie's old expiry. That renewal is spent — an HTTP query right after
  finds the session not yet due, and sends nothing — so the cookie is sent
  again by the next renewal over HTTP, a `renewAfter` later. A client whose
  only traffic is the WebSocket for longer than the lifespan minus
  `renewAfter` should renew through an HTTP route of yours. See
  [subscriptions](subscriptions.md).
- **A session first read after the response started** — by a field under
  `@defer`, when no field of the initial payload read it — is not sent: the
  headers had already gone.
- **An `auth` of your own** — a wrapper that counts or caches — must pass on
  `cookie: auth.cookie` beside `authenticate` and `types`; without it, no
  renewed cookie is sent.

`JanusContext<typeof auth, typeof access, Type>` takes the third argument
when `useJanus({ type })` narrows the server:

```ts
type StaffContext = YogaInitialContext & JanusContext<typeof auth, typeof access, 'staff'>;
// (await ctx.janus.user())?.username — a staff member's field, typed
```

Without `access`, write `JanusContext<typeof auth>`: `ctx.janus.access` is
then absent from the type, as it is from the context.

## Several issuers, one server

`useJanus({ auth })` and `janusConnection({ auth })` take, besides a
`janus()` instance, a function of the request's context answering the
instance that serves it. The context is the one the request's `ctx` is built
from: `ctx.request` over HTTP; over graphql-ws, `ctx.extra` (with the upgrade
request in `ctx.extra.request` on `ws`) and `ctx.connectionParams`.

```ts
import { createYoga } from 'graphql-yoga';
import { useJanus } from '@softistx/janus-graphql';

const issuers = { 'a.example': authA, 'b.example': authB };

const yoga = createYoga({
	schema,
	plugins: [
		useJanus({
			auth: (ctx) => issuers[new URL(ctx.request?.url ?? 'http://x').host],
			types: ['patient', 'staff'],
			access,
		}),
	],
});
```

- **Lazy and once.** The function runs the first time `user()` or
  `session()` is asked, once per context (one per operation of a batch), and
  its instance is the one that authenticates. A request that asks neither
  never calls it.
- **Isolated.** Each instance has its own store: a session token issued by A
  is unknown to B, so through B the request is anonymous (`@authenticated`
  answers `UNAUTHENTICATED`).
- **`types`.** Directives are checked when the schema is built, before any
  request, so there is no instance to read `auth.types` from. `types` names
  the user types `@authenticated(type: [...])` may use and is checked like
  `auth.types`; left out, no `type:` is checked, and a name no instance knows
  simply admits nobody. It is read only when `auth` is a function.
- **Renewal.** A renewed session cookie is sent again with the cookie
  definition of the instance that renewed it.
- **One answer or an error.** Answering `null`/`undefined` is a `TypeError`
  (`the auth resolver answered no janus() instance for this request`), and
  so is something that is not what `janus()` answered. A function that
  throws or rejects keeps its own error: throw a `GraphQLError` or a
  `JanusError` to refuse a request with the status you want.
- **Over graphql-ws,** `janusConnection({ auth })` calls the function in
  `onConnect` (a `null` answer rejects: the socket closes `4500`) and
  `context()` again for each operation; both get the same connection, so
  they must pick the same instance. `useJanus()`'s function also runs for
  those operations, with the context Yoga built from the connection.
- **Still fixed.** `access` (and its `loaders` and `conditions`) and the
  opt-in resolvers (`socialResolvers`, `passkeyResolvers`, …) take one
  instance: a permissions model per issuer is not served by this option.

## API keys: `useJanus({ apiKey: true })`

> **Service keys.** `useJanus({ apiKey: 'service' })` also accepts an object's service key (`janus({ apiKeys: { service } })`): `principal()` may then answer `via: 'serviceKey'` with `user: null`, `scopes` and the owner in `bound`; `user()` is `null`, `session()` is `null`, `apiKey()` answers its key, and the guard directives (`@authenticated`, `@fresh`, `@permission`) answer `FORBIDDEN` (403, `extensions.reason: "serviceKey"`), since they need a user: a service key's resolvers read `principal()`. With `useJanus({ type, apiKey: 'service' })` a service key is anonymous: `type` narrows the server to users of that type. Without `'service'` a service key is anonymous. See [Service keys](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/api-keys.md#service-keys).

Opt-in, and off by default. A key is read from `Authorization: Bearer` only, never from the cookie or `X-Session-Token`. With `janus({ apiKeys })` wired on `auth`, pass
`apiKey: true` and a request that presents a key (`Authorization: Bearer
sl_…`) is accepted as its owner:

```ts
useJanus({ auth, access, apiKey: true });

type Context = YogaInitialContext &
	JanusContext<typeof auth, typeof access, UserType, true>; // the 4th argument

const principal = await ctx.janus.principal(); // Principal<User> | null — narrow on `via`
if (principal?.via === 'apiKey') principal.apiKey.id;
await ctx.janus.apiKey(); // the ApiKey, or null for a session or no one
```

| With `apiKey: true` | |
| --- | --- |
| `user()` | The key's user, as for a session: `@authenticated` and `@permission` hold for a key |
| `session()` | `null` for a key — it has no session. A resolver that reads `session()` must expect it |
| `principal()`, `apiKey()` | Added; share `user()`'s one lazy `authenticate` |
| `@fresh`, `requireFresh()` | Refuse a key with `STEP_UP_REQUIRED`, 403 (`reason: 'apiKey'` in your logs): a step-up cannot make a key fresh, so the client needs a signed-in session |

Without the option nothing changes: a key-shaped bearer is anonymous,
`session()` is never `null` for a signed-in user, and `principal()` and
`apiKey()` are absent from the context and the type. A key is not renewed,
so it never sends a cookie. Over graphql-ws, `janusConnection().onConnect`
still accepts a session only; keys are an HTTP matter.

## A sign-in mutation and the device cookie

`@softistx/janus-graphql` runs no sign-in: a mutation of yours calls
`auth.signIn`. With `janus({ devices })`, that call takes the **device
token** the browser holds, as `device`, and answers a `deviceToken` to keep
in a long-lived cookie of its own — so a sign-in from a device the user had
not signed in from is told apart
([`@softistx/janus`'s devices guide](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/devices.md)).
`deviceOf(ctx.request)` reads that cookie and `sendDevice(ctx.request, token)`
sets it back, on the response Yoga sends, through `useJanus()` — the same way
the session cookie of [`socialResolvers`](../../README.md#api) is set, so it
works in any resolver and needs no cookie plugin. They are the names, defaults
and options of `@softistx/janus-hono`'s `deviceOf` and `sendDevice`.

```ts
import {
	deviceOf,
	janusMaskError,
	janusTypeDefs,
	sendDevice,
	useJanus,
} from '@softistx/janus-graphql';
import { createSchema, createYoga } from 'graphql-yoga';

const resolvers = {
	Mutation: {
		signIn: async (_: unknown, args: { email: string; password: string }, ctx: Context) => {
			const result = await auth.signIn(args, { device: deviceOf(ctx.request) });
			if (result.status === 'secondFactor') return { challenge: result.challenge };
			// …set the session cookie from result.token, as your sign-in already does
			if (result.deviceToken !== null) sendDevice(ctx.request, result.deviceToken);
			return { userId: result.user.id, newDevice: result.newDevice };
		},
	},
};

export const yoga = createYoga({
	schema: createSchema({ typeDefs: [janusTypeDefs, typeDefs], resolvers }),
	plugins: [useJanus({ auth, access })],
	maskedErrors: { maskError: janusMaskError() },
});
```

`DeviceCookieOptions` — `name` (`'janus-device'`), `domain`, `path` (`'/'`),
`sameSite` (`'Lax'`), `secure` (`true`) and `maxAge` in seconds (four hundred
days, the longest a browser keeps a cookie) — is the same object for both
helpers: give `deviceOf` and `sendDevice` the same one. The cookie is always
`HttpOnly`. `deviceOf` answers `null` for a missing or empty cookie. `sendDevice` throws a `RangeError` for a `maxAge` outside 0 to 34560000, and a `TypeError` for a name, `__Host-`/`__Secure-` prefix or attribute a browser would refuse ([troubleshooting](../troubleshooting.md#rangeerror-devicecookie-maxage-must-be-a-number-of-seconds-from-0-to-34560000-400-days-got-)).

`sendDevice` needs `useJanus()`'s `onResponse` to run, so it sets the cookie
over HTTP through Yoga only. Over graphql-ws the context has no `request`,
and both helpers throw a `TypeError` saying so — see
[troubleshooting](../troubleshooting.md#typeerror-deviceof-the-graphql-context-has-no-request--).

- **`null`, never `undefined`.** `deviceOf` answers `null` for a missing
  cookie; `undefined` means *not tracked*, and that browser would never be
  given a token, nor reported. If you read the cookie yourself, write
  `token ?? null`.
- **Give the device again to the second factor's mutation.** With an active
  second factor, `signIn` answers a challenge that carries no device:
  `auth.secondFactor.confirm(challenge, code, { device: deviceOf(ctx.request) })`, and
  the same for `recover`, `signInCode.confirm` and `magicLink.confirm`.
- **A cookie of its own, apart from the session's**, `HttpOnly` and
  `Secure`, and left in place by a sign-out: the device stays known. It
  holds one user's token — see
  [devices](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/devices.md#keeping-the-token-the-cookie).

A bearer client has no cookie jar: answer it the `deviceToken` in the
mutation's result, and take it back as an argument of the next sign-in.

## Directives

`@authenticated`, `@fresh` and `@permission` guard a field, a type or an interface
before its resolver runs: see [directives](directives.md). This page covers
what a resolver checks itself, where a directive does not fit.

## `requireUser(ctx, { type? })`

```ts
import { requireUser } from '@softistx/janus-graphql';

const resolvers = {
	Mutation: {
		admitPatient: async (_: unknown, args: { id: string }, ctx: Context) => {
			const staff = await requireUser(ctx, { type: 'staff' });
			return wards.admit(args.id, { by: staff.username }); // typed: a staff member
		},
	},
};
```

The signed-in user, narrowed to `type` — or a denial: `UNAUTHENTICATED` for
an anonymous request, `FORBIDDEN` for a user of another type. `type` takes
one user type or a list, `{ type: ['staff', 'patient'] }`, and the answer is
typed as the union of them. Without `type`, any signed-in user. An empty list
is refused — by the compiler, and with a `TypeError` for a list built at run
time — since no user could pass it.

Use it where a directive does not fit: a mutation that must know the user
anyway, or a type that depends on the arguments.

## `requireFresh(ctx, maxAge)`

```ts
import { requireFresh } from '@softistx/janus-graphql';

const resolvers = {
	Mutation: {
		transfer: async (_: unknown, { amount }: { amount: number }, ctx: Context) => {
			if (amount > 1_000) await requireFresh(ctx, '5m');
			return payments.transfer(ctx, amount);
		},
	},
};
```

The request's session, once it proved who it is less than `maxAge` ago —
signed in, or confirmed since by `auth.stepUp.confirm` — or a denial:
`UNAUTHENTICATED` for an anonymous request, `STEP_UP_REQUIRED`, 403, for an
older session or, under `apiKey: true`, for an API key. A store that cannot answer is `SERVICE_UNAVAILABLE`. It is
`@fresh` in a resolver, for a rule that depends on the arguments, on
`useJanus({ clock })`'s clock.

`maxAge` is a duration **with its unit** — `'5m'`, `'300s'`, `'1h'` — and
never a bare number: `@softistx/janus` reads a number as milliseconds, where
`@fresh(maxAge: 300)` reads seconds, so the compiler refuses one and the call
throws a `TypeError` for one built at run time. What the client does next is
in [the step-up over GraphQL](step-up.md).

## `can(ctx, permission, object, options?)`

```ts
import { can } from '@softistx/janus-graphql';

const resolvers = {
	Query: {
		record: async (_: unknown, { id }: { id: string }, ctx: Context) => {
			const record = await records.find(id);
			if (record === null) return null;
			return (await can(ctx, 'view', { type: 'record', ...record })) ? record : null;
		},
	},
};
```

`access.can` for the request's user, **typed as `access.can` is**: the
permission must be one the object's type declares, the object must carry
every field its `fromField`s read, and `{ ctx }` is required exactly when the
permission reaches a condition. An anonymous request answers `false`, with no
store call. A store that cannot answer is `SERVICE_UNAVAILABLE`, never
`false`.

**It shares the request's checks with `@permission`.** A question a directive
already asked in this request — the same object, permission and user — is
answered from that check, and two asked at once share one; a check with
`{ ctx }` is always asked. In a subscription, whose one request lasts the
whole stream, call `ctx.janus.access.can` instead, so a `revoke()` is seen. See
[one check per question](directives.md#one-check-per-question-per-request).

It needs `useJanus({ access })`: without it, `can(ctx, …)` does not compile,
and a context built by hand without `access` throws
`TypeError: can(): ctx.janus.access is not set — pass { access } to useJanus()`.
