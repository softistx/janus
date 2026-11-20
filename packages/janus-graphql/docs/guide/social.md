# Social sign-in

This page is for letting users sign in, sign up and link accounts through an
external provider (Google, GitHub, …) from a GraphQL API: the schema, the
resolvers, who keeps the flow, the cookie, the errors and the guards. It is
opt-in: nothing here is declared by `janusTypeDefs`, and a server without
social sign-in imports none of it.

The flow, the configuration, what `complete` decides and the providers are
[`@softistx/janus`'s social guide](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/social.md).
This package only puts the five calls of `auth.social` in the schema.

## The schema

```ts
import {
	janusMaskError,
	janusSocialTypeDefs,
	janusTypeDefs,
	socialResolvers,
	useJanus,
} from '@softistx/janus-graphql';
import { createSchema, createYoga } from 'graphql-yoga';

const typeDefs = /* GraphQL */ `
	type Query { me: Viewer @authenticated }
	type Mutation { noop: Boolean }
	type Viewer { email: String! }
	extend type SocialSignedIn { user: Viewer! }
`;

export const yoga = createYoga({
	schema: createSchema({
		typeDefs: [janusTypeDefs, janusSocialTypeDefs, typeDefs],
		resolvers: {
			...socialResolvers({ auth }),
			SocialSignedIn: { user: (signedIn) => signedIn.user },
		},
	}),
	plugins: [useJanus({ auth })],
	maskedErrors: { maskError: janusMaskError() },
});
```

`janusSocialTypeDefs` (also `graphql/janus-social.graphqls`) `extend`s your
`Query` and `Mutation`, so both must exist, and it uses `@authenticated` and
`@fresh`, so `janusTypeDefs` goes beside it. `socialResolvers` returns the
keys `Query`, `Mutation` and `SocialSignInResult`: with resolvers of your own
on `Query` or `Mutation`, merge the maps (`mergeResolvers` from
`@graphql-tools/merge`) instead of spreading over them.

| Field | Guard | Answers |
| --- | --- | --- |
| `socialSignInStart(provider: String!, returnTo: String)` | none | `SocialFlowStart!`: `url`, `flow`, `expiresAt` |
| `socialSignInComplete(callbackUrl: String!, flow: String!)` | none | `SocialSignInResult!`: `SocialSignedIn`, `SocialSecondFactor` or `SocialLinked` |
| `linkSocial(provider: String!, returnTo: String)` | `@authenticated @fresh(maxAge: 600)` | `SocialFlowStart!` |
| `unlinkSocial(provider: String!, accountId: ID!)` | `@authenticated @fresh(maxAge: 600)` | `Boolean!`: whether this call removed the link |
| `socialLinks` (on `Query`) | `@authenticated` | `[JanusSocialLink!]!`: `provider`, `accountId`, `email`, `linkedAt` (ISO-8601) |

`socialResolvers({ auth, type? })` takes `type` when several user types
configure `social` (it is passed to `start`, and `socialLinks`, `linkSocial`
and `unlinkSocial` answer `FORBIDDEN` to a user of another type).

### One auth instance per request

`auth` may be a function of the GraphQL context, as `passkeyResolvers()` and
`useJanus({ auth })` allow, for a server that builds one `janus()` instance
per issuer, each with its own `social` providers:

```ts
const authFor = (ctx: { request?: Request }) =>
	instances.get(new URL(ctx.request?.url ?? '').host); // none: UNAUTHENTICATED

createYoga({
	schema: createSchema({
		typeDefs,
		resolvers: { ...socialResolvers({ auth: authFor }), ...mine },
	}),
	plugins: [useJanus({ auth: authFor, types: ['user'] })],
});
```

- The function runs on every social field and may return a promise. `null` or
  `undefined` (no issuer for this host), or an instance whose `janus()` has no
  `social`, is `UNAUTHENTICATED`, 401.
- A flow belongs to the instance that started it: completing it on another
  issuer's instance is refused by that instance (`FLOW_MISMATCH` or
  `FLOW_EXPIRED`), as its store does not know the flow.
- Give `useJanus()` the same function, so `@authenticated`, `ctx.janus` and the
  resolvers agree on the instance. `type` and `answerToken` apply to every
  instance the function answers. The type is `SocialAuthSource`.

`SocialSignedIn` has no `user` field: your `Viewer` is yours. Extend the type
as above; its parent carries the signed-in user. It also has `userId`,
`expiresAt`, `created`, `linked`, `replaced` (an unverified holder of the
e-mail was taken over, the core's `social.unverifiedHolder`), `newDevice` and
`returnTo`.

## Who keeps the flow

The flow is a secret like a session token. **Yoga sets no flow cookie**:
`socialSignInStart` hands `flow` to the backend-for-frontend that called it,
which keeps it in its own `HttpOnly`, `SameSite=Lax` cookie, redirects the
visitor to `url`, and on the callback route calls
`socialSignInComplete(callbackUrl:, flow:)` with the cookie's value and the
full callback URL (only its query is read). Never put `flow` in a URL, a log
or a page. The responses that answer it (`socialSignInStart` and `linkSocial`)
carry `Cache-Control: no-store` (through `useJanus()`'s `onResponse`, over
HTTP), and so does a `SocialSecondFactor` answer with its `challenge`.

1. The BFF calls `socialSignInStart(provider: "google", returnTo: "/home")`,
   stores `flow` in its cookie and redirects to `url`.
2. The provider redirects to the BFF's callback route.
3. The BFF calls `socialSignInComplete` with the cookie and the callback URL,
   forwarding the visitor's session cookie when there is one (a link flow
   needs it), and passes the response's `Set-Cookie` on to the browser.
4. It sends the visitor to `returnTo`.

## The session cookie

A completed sign-in sets the session cookie, `auth.cookie.serialize(token,
session)`, on the GraphQL HTTP response, through `useJanus()`'s `onResponse`
as a renewed session is. So `useJanus()` is required, the server must be
Yoga (envelop alone never calls `onResponse`), and the BFF must forward the
response's `Set-Cookie`. A `SocialLinked` answer is not a sign-in and sets
none. The device cookie is not handled here, as for the other sign-in
mutations (see [the context](context.md#a-sign-in-mutation-and-the-device-cookie)).

### A connection with its own callback URL

With `@softistx/janus-social`'s `oidcConnections({ redirectUri })` given as a
function (one callback URL per connection, the defence against an identity
provider mix-up), a callback must be bound to the connection whose URL
received it, or it is refused. The resolver cannot tell which: the flow names
the connection the sign-in *started* on, not the one that received the
callback. Pass `bindCallback`, which answers `connections.callback(id, callback)`
with the `id` your callback route received.

```ts
const resolvers = socialResolvers({
  auth,
  // The BFF sets `x-sso-connection` from the path of the callback route
  // (`/auth/sso/:id/callback`) before it calls the mutation; never from
  // anything the browser can claim by itself.
  bindCallback: (callback, { ctx }) =>
    connections.callback(ctx.request?.headers.get('x-sso-connection') ?? '', callback),
});
```

`bindCallback(callback, { args, ctx })` takes the parsed callback query, the
mutation's arguments (`callbackUrl`, `flow`) and the GraphQL context, and may
be async. What it answers is handed to `social.complete` as it is: do not copy
it. A callback bound to a connection other than the flow's is refused with
`PROVIDER_ERROR`, before any request leaves the server. Without the option
nothing is bound, as before.

### A token instead of the cookie

A backend-for-frontend that keeps the API session in its own cookie and
forwards it as `Authorization: Bearer` cannot use the janus cookie. Pass
`answerToken: true`: a completed sign-in then answers the session token in
`SocialSignedIn.token` and **sets no cookie** (`token` is `null` otherwise).

```ts
const resolvers = socialResolvers({ auth, answerToken: true });
```

```graphql
mutation($u: String!, $f: String!) {
  socialSignInComplete(callbackUrl: $u, flow: $f) {
    ... on SocialSignedIn { token expiresAt returnTo }
    ... on SocialSecondFactor { challenge expiresAt methods passkeyOptions returnTo }
  }
}
```

The BFF stores `token` in its own `HttpOnly` cookie until `expiresAt` and
sends it on later calls as `Authorization: Bearer <token>`. It is a secret
like the session cookie: never in a URL, a log or a page. The response that
answers it carries `Cache-Control: no-store` (through `useJanus()`'s
`onResponse`, over HTTP), so no cache keeps it. `SocialSecondFactor`
and `SocialLinked` carry no token, as before.

## Errors

Every refusal is a `JanusError` answered through `janusMaskError()` with its
code and status, and the fixed message of that status:

| Code | Status | When |
| --- | --- | --- |
| `PROVIDER_ERROR` | 502 | The provider could not be reached, or refused the exchange. Its `cause` and `reason` stay in your logs |
| `FLOW_MISMATCH`, `FLOW_PURPOSE_MISMATCH`, `FLOW_EXPIRED` | 400 | No flow, a foreign `state`, a changed flow, a link flow started before the user's e-mail was proved, a flow of the other kind than the `purpose` expected, a lapsed flow |
| `RETURN_TO_INVALID` | 400 | `returnTo` is not a path of this site |
| `SOCIAL_PROVIDER_UNKNOWN` | 404 | A provider the user type does not configure |
| `SOCIAL_ACCOUNT_TAKEN` | 409 | The account is linked to another user |
| `LAST_SIGN_IN_METHOD` | 409 | `unlinkSocial` of the user's only way to sign in |
| `SIGN_UP_DISABLED`, `EMAIL_UNVERIFIED`, `EMAIL_NOT_VERIFIED_FOR_LINK`, `USER_INACTIVE` | per `statusOf` | `complete` refused the identity |
| `STEP_UP_REQUIRED` | 403 | `linkSocial` or `unlinkSocial` on a session older than ten minutes |
| `BAD_USER_INPUT` | 400 | `callbackUrl` is not a URL |
| `UNAUTHENTICATED` | 401 | `auth` is a function (one instance per request) and answered no instance, or one with no `social` |

A refusal of `complete` also carries, in `extensions`, what the BFF needs to
answer the visitor: `flowSpent` (`false` means the flow was not spent: keep
the cookie, the real callback may still come; anything else, clear it) and
`returnTo`, the path the flow was started with, present only after the flow
was authenticated, so a redirect to `returnTo?socialError=<code>` is safe.
`returnTo` is never in the message and not for logs. The account id, the
e-mail and the provider's error never reach the response.

```json
{ "errors": [{ "message": "Bad gateway", "extensions": { "code": "PROVIDER_ERROR", "returnTo": "/home", "flowSpent": true } }] }
```

## Guards

`linkSocial` and `unlinkSocial` are `@fresh(maxAge: 600)`, ten minutes, the
default `social.freshWithin` of the core, which `social.link` enforces
itself. The SDL's directive is fixed text: if you set another
`freshWithin`, or want `unlinkSocial` stricter, guard the field yourself
(`requireFresh()`) or ship the SDL with another `maxAge`.
