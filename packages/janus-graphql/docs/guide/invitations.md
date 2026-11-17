# Invitations

This page is for inviting people into a scope (an organization, a team, a
clinic) from a GraphQL API: the schema, the resolvers, who may invite, where
the code goes, what the invitee sees, the cookies, the errors and the traps. It
is opt-in: nothing here is declared by `janusTypeDefs`, and a server without
invitations imports none of it.

What an invitation is, its lifetime, the limits and what accepting does to an
existing account are
[`@softistx/janus`'s invitations](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/README.md).
This package puts the six calls of `auth.invitations` in the schema.

## The schema

```ts
import {
	can,
	invitationResolvers,
	type JanusContext,
	janusInvitationTypeDefs,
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
	type Viewer { email: String! }
	extend type InvitationSignedIn { user: Viewer! } # optional: the user who just signed in
`;

const schema = createSchema({
	typeDefs: [janusTypeDefs, janusInvitationTypeDefs, typeDefs],
	resolvers: {
		...invitationResolvers({
			auth, // janus({ …, invitations: { store, create, onAccepted } })
			authorize: (action, { scope }, ctx: Context) =>
				can(ctx, 'invite', { type: 'organization', id: scope }),
			sendInvitation: ({ invitation, code }) =>
				mailer.sendInvitation(invitation, `https://app.test/join#${code}`),
		}),
		InvitationSignedIn: { user: (signedIn: { user: unknown }) => signedIn.user },
	},
});

createYoga({ schema, plugins: [useJanus({ auth })], maskedErrors: { maskError: janusMaskError() } });
```

`janusInvitationTypeDefs` `extend`s your `Query` and `Mutation`. The same text
ships as `graphql/janus-invitations.graphqls`. Timestamps are ISO-8601
`String`s, and `status` is a `String` (`pending`, `accepted`, `revoked`).

| Field | Who | What |
| --- | --- | --- |
| `invitations(scope, status?, role?, ref?, lapsed?, order?, limit?, after?)` | A signed-in user `authorize` lets list | A page of the scope's invitations, `OLDEST` first unless `order: NEWEST`, with `totalCount` |
| `issueInvitation(scope, email, name, role, locale?, ref?, type?)` | A signed-in user `authorize` lets issue | Invites an address; the inviter is the request's user |
| `resendInvitation(scope, id)` | as above | A new code and lifetime; the old code stops working |
| `revokeInvitation(scope, id)` | as above | Takes a pending invitation back |
| `invitationPreview(code)` | Whoever holds the code | What the page the invitee lands on shows |
| `acceptInvitation(code, password?)` | Whoever holds the code | Accepts; a new invitee is signed in |

`ref` is an opaque reference to your own record (1 to 100 characters): given
at issue, answered on `JanusInvitation.ref` (null when absent) and usable as a
filter. `type` is the user type the invitee becomes. It is required when the
instance lists several user types (`INVITATION_INVALID`, `field: 'type'`, when
absent or unlisted); null or absent means the instance's single type. It is
answered on `JanusInvitation.type`, a `String!`: an invitation stored before
types existed reads as the first type.

`status`, `role` and `ref` filter `invitations` by equality (an empty `role` or
`ref` is `BAD_USER_INPUT`, before `authorize` is asked). `lapsed` is
`EXCLUDE` (leave out the invitations that are pending and past `expiresAt`,
keeping every other one) or `ONLY` (keep just those); `totalCount` follows it.
`lapsed` needs `@softistx/janus` 0.49 or later, the release that added it to the core.
`order` is `OLDEST`
(the default) or `NEWEST`, and `after` is the cursor of the previous page, with
the same scope, filters and order: a cursor replayed against another list is
`BAD_USER_INPUT` (`CURSOR_FILTER_MISMATCH` in the core).

```graphql
mutation {
  issueInvitation(scope: "acme", email: "grace@example.test", name: "Grace",
                  role: "member", ref: "crm-1", type: "staff") {
    invitation { id ref type }
  }
}
```

`JanusInvitationPage.totalCount` is how many invitations of the scope match the
filters, whatever the paging. It is counted only when the query selects it, only on a
page `invitations` returned (a page of your own fails), and
`authorize` is asked once, for `list`, as for the items. A pending invitation
past `expiresAt` still counts, as it is still listed.

```graphql
query {
  invitations(scope: "acme", role: "member", ref: "crm-1", order: NEWEST, limit: 20) {
    items { id email ref type status }
    nextCursor
    totalCount
  }
}
```

`resendInvitation` and `revokeInvitation` pass the request's user as `by`, so
`JanusInvitation.resentBy` and `revokedBy` (nullable `ID`s) say who did it.

## Who may invite: `authorize`

The core authorises nobody, so `authorize` is required and is the only guard:

```ts
authorize: async (action, { user, scope }, ctx: Context) => {
	await requireFresh(ctx, '10m'); // a thrown GraphQLError is answered as it is
	return can(ctx, 'invite', { type: 'organization', id: scope });
},
```

`action` is `'issue' | 'resend' | 'revoke' | 'list'`. The subject also says what
the call is about, so a guard can look at it:

| `action` | Extra field | Holds |
| --- | --- | --- |
| `issue` | `input` | `{ scope, email, name, role, locale?, ref?, type? }` as asked |
| `resend`, `revoke` | `invitation` | The stored `Invitation`, read before `authorize` runs; absent when the id names none (see below) |
| `list` | `page` | The `status`, `role`, `ref`, `lapsed` (`'exclude'` or `'only'`), `order` (`'asc'` or `'desc'`), `limit` and `after` the query gave (only those present); a malformed `status` or `limit` is `BAD_USER_INPUT` before `authorize` is asked |

```ts
authorize: (action, { user, scope, input, invitation }, ctx: Context) => {
	if (action === 'issue' && input?.role === 'admin') return isAdmin(ctx, user, scope);
	if (action === 'revoke') return invitation?.invitedBy === user.id || isAdmin(ctx, user, scope);
	return isMember(ctx, user, scope);
},
```

`JanusInvitation.invitedBy` is `null` for an invitation the system issued
(`auth.invitations.issue({ …, invitedBy: null })` from a script; the mutation
itself always records the signed-in user), so a client must not assume an id.

To type a standalone guard, use the exported `InvitationSubject` (the second
argument) and `InvitationAction` (the first).

For `resend` and `revoke`, an id that names no invitation in the scope is
`NOT_FOUND`, the same answer a refusal gives, so existence is not revealed.
`authorize` is still asked, on the scope and without an `invitation`, so both
cases take the same path. Its answer is ignored, and so is any error it throws
except a `GraphQLError` (a step-up from `requireFresh`, say), which is answered
as it is, as for a known id. A callback that reads `subject.invitation` need not
guard against this. An anonymous caller still gets `UNAUTHENTICATED` either
way. The invitation is read with the core's `invitations.get({ id, scope })`;
a `null` answer (unknown, malformed or other-scope id) is `NOT_FOUND`. `false` answers
`NOT_FOUND`, as the core does for another scope's id and `@permission` by
default: a scope's existence is not revealed. The inviter is whatever
`ctx.janus.user()` answers, an API key's owner included under
`useJanus({ apiKey: true })`; `inviterType: 'staff'` refuses (`FORBIDDEN`) a user
of another type before `authorize` runs.

## Where the code goes

The code is a secret that only the e-mail's link should carry. Two options:

- `sendInvitation({ action, invitation, code }, ctx)` — called after `issue`
  and `resend`, where you send the e-mail. The answer's `code` is `null`.
- `answerCode: true` — `JanusIssuedInvitation.code` carries it, for an inviter
  who copies the link.

Neither given is a `TypeError` at wiring: the code would reach nobody. Every
`issueInvitation` and `resendInvitation` response is `Cache-Control: no-store`
(through `useJanus()`'s `onResponse`, so over HTTP through Yoga).

If `sendInvitation` throws, the error goes up and the invitation **stays
pending**, counted against `maxPending`: call `resendInvitation` to deliver it
again.

## What the invitee sees

`invitationPreview(code)` answers the invitation's `id`, `scope`, `email`,
`name`, `role`, `locale`, `type` (the user type the invitation is for, so the
page can adapt its wording or flow), `organization`, `expiresAt` and
`needsPassword`, without spending the code, and never who invited. Then
`acceptInvitation(code, password)` answers a member of
`InvitationAcceptResult`:

| Member | When | Cookie |
| --- | --- | --- |
| `InvitationSignedIn` | A new invitee, an account whose e-mail was never proved, or a proved account with no password yet, given one | The session cookie (and the device cookie with `device`), or `token` with `answerToken: true` |
| `InvitationSecondFactor` | A second factor is still to prove | None: confirm with `confirmSecondFactor` (`janusSecondFactorTypeDefs`) |
| `InvitationSignIn` | The address belongs to a proved user who already has a password (the password given is ignored), or who has none and gave none | None: send them to the sign-in page |

An anonymous caller learns the invitation's id, scope and role and, for
`InvitationSignIn`, the address the code was sent to; never who invited and
never the id of an existing user. Every accept response is `no-store`.

### Naming the organization

The preview knows the scope as a string. To say "Join Acme School" on the
accept page, give `describeScope(scope, ctx)`: it answers `{ name }`, or `null`
for a scope it does not know, and `organization` carries the name (`null`
otherwise, or when the option is not given). A throw or rejection fails the
preview: return `null` to leave the name out. Nothing is stored: the name stays
in your data.

```ts
invitationResolvers({
  auth,
  authorize,
  sendInvitation,
  describeScope: async (scope, ctx: Context) => {
    const school = await schools.findOne({ slug: scope });
    return school === null ? null : { name: school.name };
  },
});
// query { invitationPreview(code: "…") { scope organization } }
```

## Errors

| Code | Status | When |
| --- | --- | --- |
| `INVITATION_INVALID` | 400 | A bad input (`extensions.field` names it), or a code that names no pending, unlapsed invitation: unknown, accepted, revoked, lapsed: `extensions.reason` is `unknown`, `expired`, `accepted` or `revoked` (a deactivated user, a taken login and a lost race stay `unknown`) |
| `INVITATION_LIMIT` | 409 | The scope holds `maxPending` invitations; `extensions.maxActive` |
| `INVITATION_NOT_PENDING` | 409 | `resendInvitation` or `revokeInvitation` of an accepted or revoked invitation |
| `INVITATION_REFUSED` | 403 | `acceptInvitation` refused by the `beforeAccept` hook of `invitations`; nothing was written, the invitation is still pending (`Forbidden`) |
| `PASSWORD_REQUIRED` | 400 | A new invitee (or an e-mail never proved) accepted without a password; nothing was written |
| `PASSWORD_TOO_SHORT`, `USER_INVALID`, `USER_INACTIVE` | per `statusOf` | As for `signUp` |
| `NOT_FOUND` | 404 | `authorize` answered `false`, or an id of another scope, or an unknown id on resend or revoke (`authorize` is asked without an `invitation`; its answer is ignored) |
| `UNAUTHENTICATED` | 401 | An owner field with no signed-in user |
| `BAD_USER_INPUT` | 400 | A `status` that is not one of the three, a `limit` that is not a positive integer, an `after` cursor issued for another scope, status, role, ref, lapsed or order, or a string over its maximum (`extensions.field` names it; see below) |

### Bounded arguments

Every string argument has a maximum, checked before `authorize`, a hash or a
store is asked, and refused as `BAD_USER_INPUT`, 400, with the argument in
`extensions.field`:

| Argument | Maximum |
| --- | --- |
| `password` (`acceptInvitation`) | 1024 characters |
| `code` (`invitationPreview`, `acceptInvitation`) | 43, the length of a code |
| `scope` | 512 |
| `email` | 254, once trimmed |
| `name` | 100, once trimmed |
| `role`, `ref` | 100 |
| `locale` | 35 |

The core has no maximum on a password, only a minimum; 1024 is this layer's,
so a holder of a valid code cannot make the server hash a request-sized
secret. The other maxima are the core's own, held here so the refusal comes
first. The refusal spends nothing: the code stays pending.

## Traps

- **Throttle `invitationPreview` and `acceptInvitation`.** The library does not:
  a rate limit by IP in front of GraphQL, on these two operations.
- **`describeScope` runs for whoever holds a code**, with no session: answer a
  display name only, never data the invitee should not see. A code that names
  no invitation fails before it is called.
- **Send the code by POST.** In the variables, never in a GET's URL: proxies
  and access logs keep URLs. In the e-mail's link, prefer the fragment
  (`/join#<code>`), which the browser does not send.
- **Accepting while signed in as somebody else** replaces the session cookie
  of the new invitee's accept: the page should say so, or sign the other user out first.
- **`InvitationSignIn` is not a session.** Do not treat it as a sign-in.
