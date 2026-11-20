# graxia

This page is for a server built on [`@graxia/core`](https://github.com/softistx/graxia)
(what `@alxia/graphql` 0.17 serves GraphQL with) instead of GraphQL Yoga. The
Yoga/envelop plugin of the main entry point is unchanged; the graxia entry
point, `@softistx/janus-graphql/graxia`, is beside it.

`@graxia/core` `^0.9.0` is an **optional peer**: `bun add @graxia/core` only for this entry
point. It needs `graphql` `^17.1.0`. `@graxia/envelop`'s `fromEnvelop(useJanus())` does not work, since
`useJanus()` carries Yoga's `onResponse` hook, which `fromEnvelop` refuses at
boot.

## Wiring

```ts
import { createGraxia, createSchema } from '@graxia/core';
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
| `janusGraxia(options)` | The plugin. `onContext` puts `ctx.janus` on every request's context; `onResponse` sends a renewed session as `Set-Cookie` (and the device cookie, and `Cache-Control: no-store` for a secret), as `useJanus()` does under Yoga. `setup` refuses to start over an unguarded schema (below) |
| `guardGraxiaSchema(schema, options)` | Applies `@authenticated`, `@fresh` and `@permission` to the schema, once, with `applyJanusDirectives()`. A graxia plugin cannot replace the schema it is given, so this is the one step `useJanus()` does in `onSchemaChange` that you do yourself, before `createGraxia()` |
| `janusGraxiaMaskError({ report?, fallback?, mapCode? })` | The `maskError` option of `createGraxia()`, with `janusMaskError()`'s behaviour |

`options` are `useJanus()`'s: `auth`, `types`, `access`, `type`, `clock`,
`apiKey`, `loaders` and `conditions`, with the same meaning (see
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
- `mapCode(code, error)` puts your own codes on the answers;
- every other error goes to `fallback`, whose default is graxia's own masker:
  `Unexpected error.`, `INTERNAL_SERVER_ERROR`, the `correlationId` and a
  `fix`, keeping the path and positions. A `fallback` has graxia's shape,
  `(error, { correlationId }) => GraphQLError`, not Yoga's.

Unlike Yoga's `maskError`, it has no `isDev`: graxia never shows the original
error to the client; it reaches `onUnexpected`.

## What is not here

- Subscriptions over graphql-ws (`janusConnection()`): graxia serves
  `graphql-transport-ws` itself. `ctx.janus` over its WebSocket is built from
  the upgrade request, so a cookie or bearer token the upgrade carried
  authenticates the connection's operations.
- The `useJanus()` hooks themselves stay Yoga/envelop's.
