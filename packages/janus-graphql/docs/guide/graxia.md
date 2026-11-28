# graxia

This page is for a server built on [`@softistx/graxia`](https://github.com/softistx/graxia)
(what `@alxia/graphql` 0.17 serves GraphQL with) instead of GraphQL Yoga. The
Yoga/envelop plugin of the main entry point is unchanged; the graxia entry
point, `@softistx/janus-graphql/graxia`, is beside it.

`@softistx/graxia` `^0.15.0 || ^0.16.0 || ^0.17.0 || ^0.18.0 || ^0.19.0 || ^0.20.0` is an **optional peer**: `bun add @softistx/graxia` only for this entry
point. It needs `graphql` `^17.1.0`. `@softistx/graxia-envelop`'s `fromEnvelop(useJanus())` does not work, since
`useJanus()` carries Yoga's `onResponse` hook, which `fromEnvelop` refuses at
boot.

## Moving from `@graxia/core`

graxia moved to the `@softistx` scope at 0.15.0; the old `@graxia/*` names get
no further releases. From `@softistx/janus-graphql` 0.38.0 the optional peer is
`@softistx/graxia` `^0.15.0 || ^0.16.0 || ^0.17.0 || ^0.18.0 || ^0.19.0 || ^0.20.0`, and `janusGraxia` imports from it. Swap the
package and its imports, nothing else changes:

```bash
bun remove @graxia/core && bun add @softistx/graxia@^0.15.0
```

```ts
// before: import { createGraxia } from '@graxia/core';
import { createGraxia } from '@softistx/graxia';
```

Keeping `@graxia/core` beside janus-graphql 0.38 fails with
`Cannot find module '@softistx/graxia'` (see the troubleshooting page); stay on
janus-graphql 0.37 until the app has moved.

## Wiring

```ts
import { createGraxia, createSchema } from '@softistx/graxia';
import { janusTypeDefs } from '@softistx/janus-graphql';
import {
	guardGraxiaSchema,
	janusGraxia,
	janusGraxiaMaskError,
} from '@softistx/janus-graphql/graxia';

const options = { auth, access }; // what useJanus() takes

export const graxia = createGraxia({
	schema: guardGraxiaSchema(
		createSchema()({ typeDefs: [janusTypeDefs, typeDefs], resolvers }),
		options,
	),
	plugins: [janusGraxia(options)],
	maskError: janusGraxiaMaskError({ report: (error) => logger.error(error) }),
});
```

The three calls, and what each does:

| Export | What it does |
| --- | --- |
| `janusGraxia(options)` | The plugin. `options.mapCode` puts your own codes on the errors of every result (below). `onContext` puts `ctx.janus` on every request's context; `onResponse` sends a renewed session as `Set-Cookie` (and the device cookie, and `Cache-Control: no-store` for a secret), as `useJanus()` does under Yoga. `setup` refuses to start over an unguarded schema (below) |
| `guardGraxiaSchema(schema, options)` | Applies `@authenticated`, `@fresh` and `@permission` to the schema, once, with `applyJanusDirectives()`. A graxia plugin cannot replace the schema it is given, so this is the one step `useJanus()` does in `onSchemaChange` that you do yourself, before `createGraxia()` |
| `janusGraxiaMaskError({ report?, fallback?, mapCode? })` | The `maskError` option of `createGraxia()`, with `janusMaskError()`'s behaviour |

`options` are `useJanus()`'s: `auth`, `types`, `access`, `type`, `clock`,
`apiKey`, `loaders` and `conditions`, plus `mapCode` (below), with the same meaning (see
[the context](context.md#wiring)). `auth` may be a function of the context
too, `(ctx) => instance`, with `ctx.request` the request, to serve several
issuers from one server; pass `types` then, as under Yoga.

## The renewed session cookie

Same rule as under Yoga: a session `authenticate` renewed is sent again to a
request that presented it as the session cookie, never to a bearer token or
`X-Session-Token`, never when nothing authenticated, never over a session
cookie the response already sets. Over a WebSocket there is no response to
carry one.

## An unguarded schema is refused at start

If the schema uses `@authenticated`, `@fresh` or `@permission` and was not
returned by `guardGraxiaSchema()`, `janusGraxia()`'s `setup` throws a
`TypeError` naming the fix: the directives would otherwise be declarations
that guard nothing, and the fields open. Pass the guarded schema to
`createGraxia()`, not the one you built.

## Masking errors

graxia calls `maskError(error, { correlationId })` only for an error it masks
(a plain `Error`, a library error); a `GraphQLError` of your own and every
denial (`UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `STEP_UP_REQUIRED`)
reach the client as they are.

`janusGraxiaMaskError()` then does what `janusMaskError()` does:

- a `JanusError` a resolver let through is answered with its code and status
  (`STORE_FAILED` as `SERVICE_UNAVAILABLE`, never masked into a 500);
- `report` is called once with every `JanusError` answered 5xx;
- `mapCode(code, error)` puts your own codes on the answers it masks (for the
  errors it never sees, pass the same `mapCode` to `janusGraxia()`, below);
- every other error goes to `fallback`, whose default is graxia's own masker:
  `Unexpected error.`, `INTERNAL_SERVER_ERROR`, the `correlationId` and a
  `fix`, keeping the path and positions. A `fallback` has graxia's shape,
  `(error, { correlationId }) => GraphQLError`, not Yoga's.

Unlike Yoga's `maskError`, it has no `isDev`: graxia never shows the original
error to the client; it reaches `onUnexpected`.

## Your own codes on every error: `janusGraxia({ mapCode })`

`janusGraxiaMaskError({ mapCode })` alone only reaches what graxia masks, so a
denial (`UNAUTHENTICATED`, `FORBIDDEN`) or a `GraphQLError` of your own that
already has an `extensions.code` keeps the package's code. The plugin maps
before graxia masks, so pass the **same** `mapCode` to both: the plugin covers
the errors graxia exposes, the masker the ones it masks (a `StoreFailure` as
`SERVICE_UNAVAILABLE`, an unexpected error as `INTERNAL_SERVER_ERROR`). They
never overlap, so an error is mapped once.

```ts
import type { MapCode } from '@softistx/janus-graphql/graxia';

const mapCode: MapCode = (code) =>
	code === 'UNAUTHENTICATED'
		? { code: 'auth.errors.unauthenticated', status: 401 }
		: undefined;
const options = { auth, access, mapCode };

createGraxia({
	schema: guardGraxiaSchema(schema, options),
	plugins: [janusGraxia(options)],
	maskError: janusGraxiaMaskError({ mapCode }),
});
```

`MapCode` is called with the `extensions.code` and the error, and answers a
`MappedCode` (`{ code, message?, status? }`) or `undefined` to keep the error;
`JanusGraxiaOptions` is the plugin's extra option. The plugin applies it to
every result:

- the errors of a query or a mutation (an `onExecute` after-hook, since a
  plain JSON answer never reaches `onResultChunk`);
- each event of a subscription, over server-sent events and WebSocket, each
  payload of a `@defer`/`@stream` result, and a parse or validation failure
  sent as an event (`onResultChunk`, before masking), including the failure
  of a later event.

**Not covered:** a parse or validation failure answered as plain JSON (for
example `GRAPHQL_VALIDATION_FAILED`). graxia gives a plugin no hook that can
map those errors without replacing the validator, so they keep their code; map it on the client, or serve
the operation over SSE.

`onResultChunk` exists in every `@softistx/graxia` release (0.15, the peer
floor, onwards), and the HTTP status of a plain query answer follows
`extensions.http.status` of its errors, so a `status` from `mapCode` sets it.
Under the old `@graxia/core` name (janus-graphql 0.37), 0.9 may not have
followed that status (0.11 did); the code and message were mapped on both.

Only `GraphQLError` instances are mapped, and the plugin never maps an error
it already mapped (a query over server-sent events passes both hooks).

## What is not here

- Subscriptions over graphql-ws (`janusConnection()`): graxia serves
  `graphql-transport-ws` itself, and this entry point does not cover or test
  that path.
- The `useJanus()` hooks themselves stay Yoga/envelop's.
