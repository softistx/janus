# GraphQL

`@softistx/janus-oauth/graphql` gives a GraphQL server the two screens an OAuth
server needs: the **consent screen** (what is being asked, then allow or
refuse) and the **connected applications** screen (what the user allowed,
and taking it back). It is built on
[`@softistx/janus-graphql`](https://github.com/softistx/janus/tree/develop/packages/janus-graphql): the
signed-in user comes from `useJanus()`, and the refusals are its `denial()`
codes.

`@softistx/janus-graphql` and `graphql` are **optional peers**: install them to
use this subpath. The main entry works without them.

## Wiring

```ts
import { janusTypeDefs, janusMaskError, useJanus } from '@softistx/janus-graphql';
import { oauthResolvers, oauthTypeDefs } from '@softistx/janus-oauth/graphql';
import { createSchema, createYoga } from 'graphql-yoga';

const typeDefs = /* GraphQL */ `
	type Query { me: String }
	type Mutation { signOut: Boolean! }
`;

export const yoga = createYoga({
	schema: createSchema({
		typeDefs: [janusTypeDefs, oauthTypeDefs, typeDefs],
		resolvers: [
			oauthResolvers({
				oauth, // createOAuthServer()'s result
				scopeLabels: { read: 'Read your data', write: 'Change your data' },
			}),
			resolvers,
		],
	}),
	plugins: [useJanus({ auth })],
	maskedErrors: { maskError: janusMaskError() },
});
```

`oauthTypeDefs` **extends** `Query` and `Mutation`, so your own type
definitions must declare them. Dates are ISO-8601 strings: the package defines
no scalar. The same SDL ships as `graphql/oauth.graphqls` (and
`graphql/oauth-admin.graphqls`) for a code generator.

## The consent screen

```graphql
query Consent($id: ID!) {
	oauthRequest(id: $id) {
		client { id name url host }
		redirectHost
		resource
		scopes { name label }
		authorizationDetails
		acrValues
		maxAge
		prompt
		loginHint
		expiresAt
	}
}
```

- **Show `client.id`, its `host` and `redirectHost`**, not only `client.name`:
  the name is whatever the client claims, while the id of a client identified
  by a metadata document is the URL its owner controls.
- `scopes` carries the label you gave in `scopeLabels`; a scope without one is
  labelled by its name.
- `acrValues` (`[String!]!`), `maxAge` (`Int`), `prompt` (`[String!]!`) and `loginHint` (`String`) are the request's `acr_values`, `max_age`, `prompt` and `login_hint`: empty or `null` when it sent none. They are information for your sign-in step; the server enforces none (see [authentication hints](authorization.md#authentication-hints)).
- `authorizationDetails` is the request's RFC 9396 details as a JSON array
  string, or `null` when none were asked; the package defines no JSON scalar.
  Render every one: `approveOAuthRequest` allows all of them unless it is
  given an `authorizationDetails` selection (a subset; see
  [authorization details](authorization-details.md#graphql)).
- An unknown, decided or lapsed request is `NOT_FOUND` (404).

```graphql
mutation Allow($id: ID!, $scopes: [String!], $details: String) {
	approveOAuthRequest(id: $id, scopes: $scopes, authorizationDetails: $details) { redirectTo grantId }
}
mutation Refuse($id: ID!) {
	denyOAuthRequest(id: $id) { redirectTo }
}
```

Both answer where to send the user agent (`redirectTo`, with the `code` or
the `access_denied` error, `state` and `iss`). `scopes` is a subset of what
was asked; more is `BAD_USER_INPUT` (400), and so is an empty list (`scopes: []`): deny the request instead. Omit `scopes` (or pass `null`) to allow all of them.

### A session that is not fresh

`approveOAuthRequest` needs a session that proved who it is less than
`freshWithin` ago (default `'5m'`): an older one is `STEP_UP_REQUIRED` (403),
the same code `@fresh` answers. The client then runs your step-up mutations
(`auth.stepUp.request` and `auth.stepUp.confirm`; core asks for the
authenticator app's code when the account has a second factor active, never a
weaker e-mailed one) and repeats the mutation, whose request is still pending.
Set `freshWithin` on `createOAuthServer()` too and the server checks it
again.

### Whose request is it?

A pending request is created by an anonymous `/authorize` and names no
account, so the package cannot tell whose it is. The request id is an
unguessable value that only the user agent that was redirected holds, but to
make it a strict rule, bind it yourself and say so with `ownsRequest`:

```ts
oauthResolvers({
	oauth,
	// the id you stored in a cookie at /authorize, for instance
	ownsRequest: (viewer, request, ctx) => ctx.request.headers.get('cookie')?.includes(`oauth=${request.requestId}`) ?? false,
});
```

A request it refuses is `NOT_FOUND` for `oauthRequest`, `approveOAuthRequest`
and `denyOAuthRequest`, and is left pending.

## Connected applications

```graphql
query { connectedApps { id client { id name host } resource scopes { label } authorizationDetails detailsUnreadable createdAt updatedAt } }
mutation Revoke($id: ID!) { revokeConnectedApp(id: $id) }
```

`connectedApps` lists the viewer's standing grants, oldest first.
`updatedAt` is when the allowed scopes were last set by a consent.
`authorizationDetails` is what the viewer allowed under RFC 9396, as a JSON array string (`null` for none; see [authorization details](authorization-details.md#graphql)).
`detailsUnreadable` is `true` when the stored details cannot be read:
`authorizationDetails` is then `null` although the grant may hold some, so
treat it as holding more than any grant you compare it with, and offer to
revoke it. Revoking
takes back the grant and every token it opened; a grant that is not the
viewer's is `NOT_FOUND`, like an unknown one.

## Binding a grant to an object

Pass `bound` to let the consent screen bind the grant to the object the viewer
picked, such as a workspace:

```ts
oauthResolvers({
	oauth,
	bound: {
		allowed: (viewer, bound, ctx) => can(ctx, 'use', bound), // your membership check
		required: true, // optional: every approval must name one
	},
});
```

```graphql
mutation { approveOAuthRequest(id: "…", scopes: ["read"], bound: { type: "workspace", id: "w-1" }) { redirectTo } }
query { connectedApps(bound: { type: "workspace", id: "w-1" }) { id bound { type id } } }
```

`OAuthBound { type, id }` is on `OAuthConnectedApp.bound` (`null` for none);
`OAuthBoundInput` is the argument. Approving again with another object, or
none, revokes the tokens the access opened. The server's store needs
`listBoundGrants` ([store](store.md#bound-grants-optional-capability)). See
[Refresh, revocation and grants](refresh-and-grants.md#bound-grants).

```ts
interface OAuthBoundOptions<Ctx> {
	allowed(viewer: OAuthViewer, bound: OAuthBound, ctx: Ctx): boolean | Promise<boolean>;
	required?: boolean; // default false
}
```

## Device authorization

The page where a user types the code a device shows (the [device grant](device.md)) has three fields, joined to `oauthTypeDefs`, for a signed-in viewer:

```graphql
query Lookup($userCode: String!) {
	oauthDeviceRequest(userCode: $userCode) {
		client { id name host }
		resource
		scopes { name label }
		authorizationDetails
		expiresAt
	}
}
mutation Allow($userCode: String!, $scopes: [String!], $details: String, $bound: OAuthBoundInput) {
	approveOAuthDeviceRequest(userCode: $userCode, scopes: $scopes, authorizationDetails: $details, bound: $bound)
}
mutation Refuse($userCode: String!) {
	denyOAuthDeviceRequest(userCode: $userCode)
}
```

- `userCode` is taken as typed: `bcdf ghjk` and `BCDF-GHJK` are the same code.
- `approveOAuthDeviceRequest` and `denyOAuthDeviceRequest` answer `true`. Approving needs a fresh session (`freshWithin`, default `'5m'`): `STEP_UP_REQUIRED` otherwise, and nothing is decided. `scopes` may only narrow what `oauthDeviceRequest` showed; omit it or pass `null` to allow all of them. `authorizationDetails` is a JSON array string of elements taken from `oauthDeviceRequest`: a subset of what was asked, `null` or omitted for all of them; a detail that was not asked for is `NOT_FOUND`, like an unasked scope, and a string that is not a JSON array of objects is `BAD_USER_INPUT`. `scopes: []` is `BAD_USER_INPUT` (400), answered before the code is looked up and whatever the code, unless `authorizationDetails` selects at least one detail (a request that asked only for details is approved by omitting `scopes`, or with `scopes: []` and a non-empty selection); deny the request to allow nothing. The selection is read with the limits of every authorization details input (8 KiB, 16 details, 8 levels, no repeated key, safe numbers): a breach is `BAD_USER_INPUT` naming the shape, never a value. `bound` is as in `approveOAuthRequest`.
- **Every miss is the same `NOT_FOUND`** (404, "The authorization request was not found"): an unknown, lapsed or decided code, a scope or authorization detail that was not asked for (where `approveOAuthRequest` answers `BAD_USER_INPUT`), and a server without `deviceAuthorization`. Nothing tells the cases apart, so send `scopes` taken from `oauthDeviceRequest`'s answer.
- Show `client.id` and its `host` beside the name, and the scopes with their labels: [Security](device.md#security) explains why.
- `ownsRequest` does not apply: a device request has no owner until someone approves it.

### Throttling the guesses

A user code is short and typed by hand, so the guesses are the attack. `beforeUserCodeLookup(ctx)` runs before every lookup of the three fields, once the viewer is known to be signed in and before the store is read; throw a GraphQL error from it and the client gets that error unchanged:

```ts
import { denial } from '@softistx/janus-graphql';
import { oauthResolvers } from '@softistx/janus-oauth/graphql';

oauthResolvers({
	oauth,
	async beforeUserCodeLookup(ctx) {
		const viewer = await ctx.janus.user(); // the context useJanus() builds; add your own address to the key
		if (!(await limiter.allow(`user-code:${viewer?.id ?? 'anonymous'}`))) { // `limiter` is yours
			throw denial('FORBIDDEN', 'Too many attempts: wait a few minutes');
		}
	},
});
```

The hook runs before the store is read, so it cannot tell a miss from a hit: limit the attempts per viewer and per address whatever the answer will be. Without the hook, nothing limits the guesses.

### Refusing an approval

`beforeApprove(approval, ctx)` runs once before each approval, `approveOAuthRequest` and `approveOAuthDeviceRequest`, after the viewer, the fresh session, the selection and `bound` are checked and the pending request is read, and before anything is decided. Use it to refuse from the request's `authorizationDetails`, for example a detail whose type, key or value your catalogue no longer defines. Throw to refuse; the request stays pending, so the viewer can still deny it:

```ts
import { OAuthError } from '@softistx/janus-oauth';
import { oauthResolvers } from '@softistx/janus-oauth/graphql';

oauthResolvers({
	oauth,
	async beforeApprove({ flow, viewer, request, scopes, authorizationDetails }, ctx) {
		// `request.authorizationDetails`: everything the client asked for.
		// `authorizationDetails`: the subset the viewer allows (`undefined` allows all of them).
		const allowed = authorizationDetails ?? request.authorizationDetails;
		if (!allowed.every((detail) => catalogue.supports(detail))) { // `catalogue` is yours
			throw new OAuthError('invalid_authorization_details', 'a requested detail is no longer supported');
		}
	},
});
```

- The argument is an `OAuthApproval` and its `request` an `OAuthApprovalRequest`, both exported from `@softistx/janus-oauth/graphql` to type a hook written apart: `import type { OAuthApproval } from '@softistx/janus-oauth/graphql'`.
- `approval.flow` is `'authorization_code'` or `'device_code'`; `approval.viewer` is the signed-in viewer; `approval.request` is `{ client, resource, scopes, authorizationDetails, createdAt, expiresAt }` (plus `acrValues`, `maxAge`, `prompt` and `loginHint` in the authorization-code flow), what the consent screen showed (`createdAt` is when the pending request was made: for a [pushed request](par.md), when it was redeemed); `approval.scopes` and `approval.authorizationDetails` are the viewer's selection, `undefined` when omitted.
- A thrown GraphQL error reaches the client unchanged. An `OAuthError` of code `invalid_authorization_details`, `invalid_scope` or `unmet_authentication_requirements` answers `BAD_USER_INPUT` (400), in both flows; any other `OAuthError` answers `NOT_FOUND`.
- It does not run for an unknown request or code, a stale session (`STEP_UP_REQUIRED`), a bad selection or a refused `bound`: those answer first. `denyOAuthRequest` and `denyOAuthDeviceRequest` never call it.
- In the device flow the resolver looks the user code up once after `beforeUserCodeLookup`, so the throttle counts the call once; do not look the code up again to throttle it.

### Recording how the viewer authenticated

`approveOptions(approval, ctx)` runs once per approval, right after `beforeApprove`, in both flows, with the same arguments (and may be async). It answers `{ amr, acr, authTime, sid }`, which the resolver passes to `approve` / `approveDevice`, so the code, the tokens and the ID token carry them. Returning `undefined`, or leaving `authTime` out, keeps the default (`authTime` from the session); `authTime: null` says the time is [unknown](openid-hooks.md#an-unknown-authentication-time), so the tokens carry none, and on a request that sent `max_age` the mutation answers `BAD_USER_INPUT` (400) and leaves the request pending. `approval.request` also carries `acrValues`, `maxAge`, `prompt` and `loginHint` in the authorization-code flow (absent in the device flow), to decide what to record:

```ts
oauthResolvers({
	oauth,
	async approveOptions({ viewer }, ctx) {
		const proof = await lastProof(ctx, viewer.id); // yours
		return { amr: proof.methods, acr: proof.level, authTime: proof.at };
	},
});
```

With `@softistx/janus` 0.71 or later, the session already holds the proof: `ctx.janus.session()` answers `amr` (the methods proved at sign-in and each step-up) and `authenticatedAt` (the last proof).

```ts
import { isMultiFactor } from '@softistx/janus';

oauthResolvers({
	oauth,
	async approveOptions(_approval, ctx) {
		const session = await ctx.janus.session();
		if (session === null) return undefined;
		return { amr: [...session.amr], acr: isMultiFactor(session) ? 'mfa' : 'pwd', authTime: session.authenticatedAt };
	},
});
```

The `acr` strings are yours to choose; map them to what your clients ask for in `acrValues`.

- `amr` must be an array of strings (a `TypeError` otherwise, raised by `approve` after the hook returns, so it is not mapped to a GraphQL error code; see [troubleshooting](../troubleshooting.md#typeerror-approve-amr-must-be-an-array-of-strings)); `acr` a string; `authTime` a `Date` or `null`. The type `OAuthApproveOptions` is exported from `@softistx/janus-oauth/graphql`.
- A thrown error is mapped like `beforeApprove`'s, and the request stays pending.

## Another account's grants

For support or an administrator, pass `admin` and put `oauthAdminTypeDefs` in
the schema:

```ts
import { can } from '@softistx/janus-graphql';
import { oauthAdminTypeDefs } from '@softistx/janus-oauth/graphql';

oauthResolvers({
	oauth,
	admin: (_viewer, { userId }, ctx) => can(ctx, 'manage', { type: 'account', id: userId }),
});
```

```graphql
query { adminConnectedApps(userId: "…") { id client { name } } }
mutation { adminRevokeConnectedApp(userId: "…", id: "…") }
```

`admin` answers whether this viewer may manage this account's grants; `false`
is `FORBIDDEN` (403). Without `admin` the fields do not exist.

To require a recent sign-in before an administrator revokes someone else's
grant, set `adminFreshWithin`: a session older than it gets `STEP_UP_REQUIRED`
(403) from `adminRevokeConnectedApp`, for your step-up to answer. It is checked
after `admin`, so a viewer without the permission still gets `FORBIDDEN`. The
listing and the viewer's own `revokeConnectedApp` never ask. Off by default.

```ts
oauthResolvers({ oauth, admin: canManage, adminFreshWithin: '5m' });
```

## Several issuers

`oauth` may be a function of the GraphQL context that picks the server of the
request, for a process that serves several issuers
([guide](issuers.md#graphql)):

```ts
oauthResolvers({ oauth: async (ctx) => (await issuers.serverFor(ctx.request)) ?? fail() });
```

## Wrapping a resolver

`oauthResolvers()` answers a typed map: each field of `Query` and `Mutation` is a
GraphQL resolver `(parent, args, context, info)` that returns a promise of its
schema type, so a host can wrap one and call it without a cast. The admin fields
are present only when `admin` is set.

```ts
import { type OAuthGraphQLContext, oauthResolvers } from '@softistx/janus-oauth/graphql';
import type { createOAuthServer } from '@softistx/janus-oauth';

declare const oauth: ReturnType<typeof createOAuthServer>; // your server
interface AppContext extends OAuthGraphQLContext {
	readonly tenant: string;
}
declare const audit: (ctx: AppContext, id: string, grantId?: string | null) => void; // yours

const resolvers = oauthResolvers<AppContext>({ oauth });
const approve = resolvers.Mutation.approveOAuthRequest;

const approveAndLog: typeof approve = async (parent, args, ctx, info) => {
	const decision = await approve(parent, args, ctx, info); // { redirectTo, grantId? }
	audit(ctx, args.id, decision.grantId);
	return decision;
};
```

The result types are exported, in alphabetical order: `ApproveOAuthDeviceRequestArgs`,
`ApproveOAuthRequestArgs`, `OAuthAdminResolvers`, `OAuthClientView`,
`OAuthConnectedAppView`, `OAuthDecisionView`, `OAuthDeviceRequestView`,
`OAuthFieldResolver<Args, Result, Ctx>`, `OAuthRequestView`, `OAuthResolvers`,
`OAuthScopeView`, `OAuthViewerMutationResolvers` and `OAuthViewerQueryResolvers`.

## Options

| Option | Default | Does |
| --- | --- | --- |
| `oauth` | required | `createOAuthServer()`'s result, or `(ctx) => server` (may be async) to pick it per request |
| `freshWithin` | `'5m'` | How recently the session proved who it is, to approve |
| `userType` | any | Only users of this type reach the fields; another is `FORBIDDEN` |
| `scopeLabels` | none | A label per scope name |
| `ownsRequest` | any signed-in viewer | Whether this viewer may see and decide this request |
| `adminFreshWithin` | off | How recently the session proved who it is, to revoke another account's grant (needs `admin`) |
| `beforeUserCodeLookup` | none | Runs before every user-code lookup of the device fields; throw to refuse ([Throttling the guesses](#throttling-the-guesses)) |
| `beforeApprove` | none | Runs once before each approval, in both flows, with the pending request and the viewer's selection; throw to refuse, the request stays pending ([Refusing an approval](#refusing-an-approval)) |
| `approveOptions` | none | Runs once per approval after `beforeApprove`; answers `{ amr, acr, authTime, sid }` for `approve` / `approveDevice` ([Recording how the viewer authenticated](#recording-how-the-viewer-authenticated)) |
| `bound` | off | Turns on `approveOAuthRequest(bound:)`: `allowed(viewer, bound, ctx)` says whether the viewer may bind access to that object; `required` makes every approval name one |
| `admin` | off | Turns on the admin fields; answers whether the viewer may manage that account |

## Errors

| Code | Status | When |
| --- | --- | --- |
| `UNAUTHENTICATED` | 401 | No signed-in user |
| `STEP_UP_REQUIRED` | 403 | `approveOAuthRequest` or `approveOAuthDeviceRequest` with a session older than `freshWithin`, or `adminRevokeConnectedApp` with one older than `adminFreshWithin` |
| `FORBIDDEN` | 403 | A user of another type than `userType`, or `admin` or `bound.allowed` said no |
| `NOT_FOUND` | 404 | An unknown, decided or lapsed request (and, for the device fields, an unasked scope or a server without the device grant); a request `ownsRequest` refused; a grant that is not the account's |
| `BAD_USER_INPUT` | 400 | A scope that was not asked for; a `bound` when the server takes none, is malformed, or is missing while `bound.required` is set |
