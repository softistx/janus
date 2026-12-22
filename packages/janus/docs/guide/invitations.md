# Invitations

Inviting somebody into an organization: a person with the right to invite
names an address, a role and a scope (a school, a team, a workspace); the
invitee follows a link, picks a password if the type has one and they have none,
and lands signed in.
`janus({ invitations })` adds `auth.invitations` to the instance: **issue**,
**resend**, **revoke**, **list**, **preview** and **accept**. Without the block
there is no `auth.invitations` — not at run time, and not in the type.

An invitation is a **scope** (a string of yours), an **address**, a **name**, a
**role** (a string of yours) and a **locale**. Janus keeps the invitation, its
lifetime and its one-time code; **what a role lets someone do, and who may
invite into a scope, stay with the application** — `onAccepted` is where it
adds the new member.

## Wiring

```ts
import { createMemoryInvitations, janus } from '@softistx/janus';

const auth = janus({
	user: User, // a type with an e-mail: a password login that is the e-mail, or no password
	password: { login: 'email' },
	store,
	hasher,
	invitations: {
		store: createMemoryInvitations(), // or an adapter's: createMongoInvitations(db), createDrizzleInvitations(db, { tables })
		lifetime: '7d',
		maxPending: 200,
		// The fields of the user an invitation makes, for an invitee with no account.
		create: (invitation) => ({ email: invitation.email, name: invitation.name, locale: invitation.locale }),
		// Before anything is written: return false to refuse, and the invitation stays pending.
		beforeAccept: async ({ invitation, user }) => {
			return directory.stillExists(invitation.email);
		},
		// The application adds the user to the scope with the role. If it throws, the invitation can be accepted again.
		onAccepted: async ({ invitation, user }) => {
			await memberships.add({ scope: invitation.scope, userId: user.id, role: invitation.role });
		},
		events: (event) => audit.write(event),
	},
});
```

| Option | Default | Meaning |
| --- | --- | --- |
| `store` | required | An [`InvitationStore`](adapters.md). A port of its own, **not** a slot of `store`: the identity stores are unchanged |
| `create` | required | The fields of the user an invitation makes (its address, name, locale), validated by the type's schema. Called only for an invitee with no account |
| `beforeAccept` | none | Called when a code names a pending invitation, **before anything is written** (the claim, the user, the proof of the e-mail, the password), with the invitation and `{ id, type }` of the user who already holds its e-mail, or `user: null`. Return `false` to refuse: `accept` throws `INVITATION_REFUSED` (403), the invitation stays pending and can be accepted later; `true` goes on. A throw is thrown as it is, with nothing written. It runs on every accept path (new user, existing user, second factor) not for a code that names no pending invitation, and not for a deactivated user (`INVITATION_INVALID`). **It may run for an accept that then loses the claim to a concurrent one: keep it free of side effects** |
| `onAccepted` | required | Called once the invitee is a user, with the invitation and `{ id, type }` of the user. Where the application adds them to the scope with the role |
| `type` | the only user type | The user type an invitation makes or signs in, or a **list** of them ([several types](#several-user-types)). Required with several types. A type has an e-mail and either no password ([passwordless](#user-types-with-no-password)) or a password whose login is that e-mail |
| `lifetime` | `'7d'` | How long a code is good for, from `issue` or `resend` |
| `maxPending` | none | Pending invitations, not lapsed, one scope may hold (1 to 10000). Absent, no limit: the application limits what it can see |
| `events` | none | Called with each [invitation event](events.md#invitation-events), awaited |

A wrong value is a `TypeError` naming it, at wiring: `janus: invitations.create
must be a function …`, `janus: invitations.type must name the user type an
invitation makes: this instance has several`, `janus: invitations.type: "<name>"
must have no password, or sign in with a password whose login is its e-mail …`,
`janus: invitations.type must be a user type, or a non-empty list of distinct
user types`, `janus: invitations.type: "<name>" is listed twice`. `invitations` is a
reserved user type name.

## Several user types

One `invitations` block can invite different kinds of user: list them in
`type`, and say which one each invitation is for when you issue it.

```ts
const auth = janus({
	users: {
		staff: { schema: Staff, password: { login: 'email' } },
		guardian: { schema: Guardian }, // no password: see below
	},
	store,
	hasher,
	invitations: {
		store: createMemoryInvitations(),
		type: ['staff', 'guardian'], // list the type your invitations were issued for before this option first
		create: (invitation) => ({ email: invitation.email, name: invitation.name }),
		onAccepted: async ({ invitation, user }) => {
			await memberships.add({ scope: invitation.scope, userId: user.id, role: invitation.role });
		},
	},
});

await auth.invitations.issue({ scope, email, name, role, invitedBy: current.user, type: 'guardian' });
const shown = await auth.invitations.preview(code); // shown.type === 'guardian'
```

- **`issue({ type })` is optional only with one type.** With several, an absent
  or unlisted `type` is `INVITATION_INVALID` (`field: 'type'`, `issue: type must
  be one of "staff", "guardian"`). It is a `string`, checked at run time.
- **The type is fixed at issue.** `resend` and `revoke` keep it; to change it,
  issue again. It is answered as `invitation.type` (on `issue`, `list`, the
  hooks and `accept`) and as `preview(code).type`.
- **`create`, `beforeAccept` and `onAccepted` keep their signatures**: read
  `invitation.type` to tell the kinds apart. `beforeAccept` sees the user who
  holds the address *on the invitation's type*; `accept` makes, proves or signs
  in a user of that type.
- **One pending invitation per scope and address, across types**: issuing as
  another type revokes the pending one and makes a new one.
- **An invitation stored before the field existed has no type**, and reads as
  the **first type listed**. List the type you used until now first.
- **A stored type that is no longer listed** (you removed it from `type`) is
  still listed by `list`, but `preview` and `accept` answer `INVITATION_INVALID`
  like any code that names no invitation.
- **The store must keep `type`.** With several types, `issue` reads the
  invitation back once and throws a `TypeError` if the store did not return the
  type it was given: a dropped type would read as the first one listed. The
  memory store, `@softistx/janus-mongo` and `@softistx/janus-drizzle` keep it;
  a custom adapter passes the conformance case `invitations.insert.type`.
- The GraphQL SDL (`@softistx/janus-graphql`) issues only single-type
  configurations until it learns the `type` argument.

## User types with no password

A type with no `password` can be invited: there is nothing for the invitee to
choose, and they come back with the link or code they already use. It needs an
e-mail (the invitation is for an address).

```ts
users: { guardian: { schema: Guardian } }, // Guardian has a required string `email`
invitations: { store, type: 'guardian', create, onAccepted },
```

`preview` answers `needsPassword: false` for it, and `accept` ignores any
`password` sent. By who holds the address:

| Who holds the address | What `accept` does | Answer |
| --- | --- | --- |
| Nobody | Creates the user `create` describes, with the e-mail proved | `signedIn` |
| A user whose e-mail was never proved | Runs `verifyEmail.proveFirst` (what an unproved account held is dropped, every session revoked) | `signedIn` |
| A user whose e-mail is proved | Leaves them as they are | `signIn`: send them to your link or code page |

## Issuing

```ts
const current = await auth.authenticate(request);
if (current === null) return new Response(null, { status: 401 });
// Authorising the inviter is yours: may current.user invite into this scope?
await assertCanInvite(current.user, scope);

const { invitation, code } = await auth.invitations.issue({
	scope,
	email: 'ada@example.com',
	name: 'Ada Lovelace',
	role: 'teacher',
	locale: 'fr-CA', // optional
	ref: person.id, // optional: your own record's id, opaque to Janus
	type: 'staff', // required with several user types, see below
	invitedBy: current.user,
});
// code: 43 base64url characters — put it in the e-mail's link now. Only its sha256 is stored.
```

- **The code is shown once.** It is 32 random bytes; the store holds its
  `sha256`, so a dump of it cannot be replayed. A lost code is a `resend`.
- **One pending invitation per scope and address.** Issuing again for an
  address that has one **revokes the old one** (lapsed or not) and makes a new
  one, with a new id and a new code: the old link stops working. Only the invitation pending when the issue began is replaced: of concurrent issues exactly one wins; the others throw `INVITATION_PENDING`. A refused issue
  that replaced one (a race over `maxPending`) leaves the old one revoked.
- A scope, address, name, role, locale, `ref`, `type` or `invitedBy` (neither a user, a user id nor `null`) that cannot be kept is
  `INVITATION_INVALID` (400) with `field`, and nothing is written. The address is
  normalised as a login is.
- At `maxPending` pending invitations that have not lapsed, in the scope and
  none this address's own: `INVITATION_LIMIT` (409, `maxActive`).
- **`ref` ties the invitation to your own record** (a person row the inviter
  already made): any string of 1 to 100 characters, kept as given, answered back
  as `invitation.ref` (`null` when none) and kept by `resend` and `revoke`. It
  is fixed at issue: to change it, issue again. Janus never reads it; it is
  indexed with the scope so `list` and `count` can filter on it.
- **A system issue has no inviter.** A first administrator created from a
  script or a migration has no user to be the inviter: pass `invitedBy: null`.

  ```ts
  const { invitation, code } = await auth.invitations.issue({
  	scope, email: 'root@example.com', name: 'Root', role: 'admin',
  	invitedBy: null, // the system; invitation.invitedBy is null
  });
  ```

  The invitation is stored and answered with `invitedBy: null`, and so are its
  events. The key stays required, so leaving `invitedBy` out (a forgotten
  inviter) is a type error and `INVITATION_INVALID`, never a silent system
  issue. Send its e-mail without an `inviter` (`mail.invitation` has copy for
  it).
- **Who may invite is yours.** `issue` does not know your roles: check before
  calling.

## Sending the link

`@softistx/janus-mail` has a ready invitation e-mail, `mail.invitation`. Janus
hands you the code; you build the link and the e-mail says the rest.

```ts
const { invitation, code } = await auth.invitations.issue({ scope, email, name, role, invitedBy: current.user });

await mail.invitation(
	{ email: invitation.email, locale: invitation.locale === null ? undefined : [invitation.locale] },
	{
		inviter: current.user.name,
		organization: organizationName(scope),
		role: roleLabel(invitation.role), // optional text
		link: `https://acme.example/invitations/accept?code=${encodeURIComponent(code)}`, // your accept page
		expiresAt: invitation.expiresAt,
	},
);
```

The accept page is yours. **A GET on it must spend nothing** — mail scanners
open links — so it calls `preview` (below) and shows a form; the form's POST
calls `accept`. If sending fails, the invitation exists and still stands:
`resend` gives it a new code to send again.

## Resending and revoking

```ts
const again = await auth.invitations.resend({ id, scope }); // { invitation, code }: new code, new lifetime
await mail.invitation(/* … with again.code … */);

const revoked = await auth.invitations.revoke({ id, scope }); // the invitation, now revoked
```

Name who acts with `by`, the actor's user id, for an audit trail:

```ts
await auth.invitations.resend({ id, scope, by: admin.id }); // invitation.resentBy === admin.id
const revoked = await auth.invitations.revoke({ id, scope, by: admin.id });
revoked.revokedBy; // admin.id
```

`by` is optional (calls without it keep working) and Janus does not check it.
`revokedBy` is `null` until a revoke names someone. `resentBy` is the **last**
resender: a resend that names nobody sets it back to `null`. The matching
events carry `by` when it was given.

- Both take the `scope`: an id of another scope is `NOT_FOUND`, the same as an
  unknown or malformed one, so a request cannot tell which invitations exist
  elsewhere.
- `resend` works on a pending invitation, lapsed or not; the old code stops
  working. Reviving a **lapsed** one takes a place like an `issue` does, so with
  `maxPending` set it is `INVITATION_LIMIT` when the scope is already full; a
  resend of one that has not lapsed takes none. `revoke` takes a pending one back, lapsed or not.
- On an accepted or revoked invitation both are `INVITATION_NOT_PENDING` (409).

## Importing history

```ts
const report = await auth.invitations.importHistory(
	[
		{ key: 'inv-42', scope: 'school-1', email: 'ada@example.com', name: 'Ada', role: 'teacher',
		  status: 'accepted', createdAt, acceptedAt, acceptedBy: ada.id },
		{ key: 'inv-43', scope: 'school-1', email: 'bob@example.com', name: 'Bob', role: 'teacher',
		  status: 'revoked', createdAt, revokedAt },
	],
	{ dryRun: true }, // look first; nothing is written
);
// { dryRun: true, inserted: 2, present: 0, refused: 0, items: [{ key, id, outcome }, …] }
```

For an application that moves from another system: copies its accepted,
revoked and lapsed pending invitations in as history, **with no event, no mail
and no code**. An imported record cannot be previewed or accepted (its code
hash matches nothing); `list`, `get` and `count` see it.

- It is **idempotent by (`scope`, `key`)**: the id is derived from them, so a
  record already imported is reported `present` and left alone. **Concurrent
  runs of the same records may both report `inserted`**; one write wins.
- A bad record is reported `refused` with a `reason` (`invalid` and its
  `field`, `unknown-type`, `live-pending`, `pending-held`, `duplicate-key`, `key-taken`) and
  the others go on. A live pending record is refused: issue it.
- At most 1000 records per call; a wrong call shape is a `TypeError`.
- `acceptedBy`, `revokedBy` and `invitedBy` are Janus user ids.
- A store that expires invitations (a Mongo TTL index, `deleteExpiredInvitations`)
  drops imported history too: see [Migrating invitations](migrating-invitations.md)
  for the field mapping, the dry run and what keeps it.

## Listing

```ts
const page = await auth.invitations.list(scope, { status: 'pending', limit: 20 });
const next = await auth.invitations.list(scope, { status: 'pending', limit: 20, after: page.nextCursor });

// The invitation of one of your records, newest first, and how many are pending.
const mine = await auth.invitations.list(scope, { ref: person.id, order: 'desc', limit: 1 });
const pending = await auth.invitations.count(scope, { status: 'pending' });
const teachers = await auth.invitations.count(scope, { role: 'teacher', ref: person.id });

// Lapsed invitations (pending, `expiresAt` at or before now) out of an admin screen, with a matching total.
const live = await auth.invitations.list(scope, { lapsed: 'exclude' });
const liveTotal = await auth.invitations.count(scope, { lapsed: 'exclude' });
const lapsed = await auth.invitations.list(scope, { lapsed: 'only' });

// One invitation by id, e.g. to authorize a resend or a revoke.
const one = await auth.invitations.get({ id, scope }); // Invitation | null
```

`lapsed` is `'exclude'` or `'only'` (another value is a `TypeError`); absent
keeps every invitation, lapsed ones included. A lapsed invitation is one
stored `pending` whose `expiresAt` is at or before the core clock's now, the
instant of expiry included. `'exclude'` leaves those out and keeps every other
record, of any status; `'only'` keeps only those. With `status` it intersects,
so `status: 'accepted'` with `lapsed: 'only'` is empty: an accepted invitation
is never lapsed. A cursor is bound to `lapsed` too: reusing it with another
value is a `CursorFilterMismatchError`.

`get` costs one store read, whatever the scope holds, and answers the same
`Invitation` as `list` (with `ref`). It is `null` for an id that is unknown,
malformed or of another scope, so a request-supplied id reveals nothing about
other scopes. A store outage throws; it is never `null`.

`list` answers one scope's invitations, **oldest first** (`order: 'desc'` for
newest first), as `Invitation`s (no code, no hash), of one `status`
(`'pending' | 'accepted' | 'revoked'`), `role` and `ref`, or all. The filters
combine (all must match). `limit` is 20 when absent, at most 100; `after` is the
previous page's `nextCursor`, **with the same scope, filters and order**: the cursor is bound to the list it was issued for, and replayed against another one it is refused with `CURSOR_FILTER_MISMATCH` (`CursorFilterMismatchError`, 400; `BAD_USER_INPUT` in `@softistx/janus-graphql`). A `pending` invitation whose
`expiresAt` has passed is lapsed: it is still listed as `pending`, and `resend`
revives it. A status, role, ref, lapsed or order that is not valid is a `TypeError`,
never an unfiltered answer. A cursor that `list` handed out before the upgrade that bound cursors to their list is refused as `INVALID_CURSOR`; the client restarts from the first page.

`count(scope, { status?, role?, ref?, lapsed? })` answers how many invitations match the
same filters, with no page limit. `status: 'pending'` is the **stored** status:
a lapsed invitation counts, as it is listed. A scope without invitations is `0`.

## Previewing

```ts
const code = new URL(request.url).searchParams.get('code') ?? '';
try {
	const invitation = await auth.invitations.preview(code);
	// { id, scope, email, name, role, locale, expiresAt, needsPassword } — nothing about who sent it
} catch (error) {
	if (error instanceof InvitationInvalidError) return Response.json({ code: error.code }, { status: 400 });
	throw error;
}
```

`preview` reads the invitation a code names **without spending it**, for the
page the invitee lands on ("Ada, you are invited to Globex as teacher"). It is
unauthenticated, so it answers only the `InvitationPreview` fields.
`needsPassword` is `false` only when the address belongs to a user with a
proved e-mail **and** a password (`accept` then answers `signIn` and needs no
password); it is `true` for a new invitee, for an account whose e-mail was never
proved, and for a proved account that holds no password. The page shows its
password field from it, before it calls `accept`. Every code
that names no pending, unlapsed invitation — unknown, malformed, accepted,
revoked, lapsed — is the same `INVITATION_INVALID`; `error.reason` tells them
apart (`'unknown'`, `'expired'`, `'accepted'`, `'revoked'`, typed `InvitationRefusal`: the code is the
invitee's own secret). A deactivated user, a taken login and a lost race stay
`'unknown'`. **Janus does not throttle it**: put a rate limit in front of the
route.

## Accepting

```ts
const accepted = await auth.invitations.accept({ code, password, device });

switch (accepted.status) {
	case 'signedIn':
		// a session: put accepted.token in the cookie; accepted.user, accepted.invitation
		break;
	case 'secondFactor':
		// the user has a second factor to prove, as for any sign-in
		break;
	case 'signIn':
		// the address already belongs to a proved user, who is NOT signed in: send them to the sign-in page
		break;
}
```

**The code is the proof of the invitee's inbox**, so no other proof is asked.
`accept` claims the invitation first, under its version: of two concurrent
accepts exactly one wins and the other is `INVITATION_INVALID`. Then, by who
holds the address:

| Who holds the address | What `accept` does | Answer |
| --- | --- | --- |
| Nobody | Creates the user `create` describes, with the e-mail proved and `password` set | `signedIn` (or `secondFactor`) |
| A user whose e-mail was never proved | Runs `verifyEmail.proveFirst` — **their old password, second factor and avatar are dropped, every session revoked** — then sets `password` | `signedIn` (or `secondFactor`) |
| A user whose e-mail is proved, with a password | Leaves them as they are; `password` is ignored | `signIn`, nobody signed in |
| A user whose e-mail is proved, with no password | Sets `password` when one is given (what a retry after a failed `setPassword` finds) | `signedIn` (or `secondFactor`); without a `password`, `signIn` |

A proved account with no password (a social-only one) of a type that has a
password is given the invitation's `password` on accept and signed in. A type
with no password at all has [its own table](#user-types-with-no-password).

For a proved user nothing is signed in on purpose: an invitation proves the
inbox, not who holds the account. `onAccepted` has run for them too, so they
are in the scope after they sign in as usual.

- `password` is **required** for the first two rows: without it `PASSWORD_REQUIRED`
  (400), with nothing written and the invitation still pending. It is checked
  against the type's policy before any user is made (`PASSWORD_TOO_SHORT`).
- `device` is as for any sign-in (a [device](devices.md) hint).
- **If anything fails before `onAccepted` returns, the claim is released** and
  the invitation can be accepted again; once `onAccepted` returned, it stays
  accepted. A release that fails too is a `JANUS_INVITATION_RELEASE_FAILED`
  warning and the first error is the one thrown.
- **A retry after a failed `onAccepted` answers `signIn`.** The first try made
  the user, proved their e-mail and set the password; the retry finds a proved
  user with a password and, by the table, signs nobody in. If instead the
  failure was `setPassword` itself (the user is proved and holds no password),
  the retry sets the password it is given and signs them in. **The accept page must handle `signIn` after an
  error**: send the person to sign in with the password they just chose. See
  [troubleshooting](../troubleshooting.md#a-retry-after-a-failed-onaccepted-answers-signin).
- **Janus does not throttle `accept`** (nor `preview`): rate-limit the route.
- `accepted.invitation` is the invitation, now `accepted`.

## Accepting as a signed-in user

A proved account is told `signIn` by `accept`. Once the person is signed in —
or when the page is opened with a session already — `acceptAs` takes the
invitation for them:

```ts
const viewer = await auth.authenticate(request); // your session cookie, never the request body
if (viewer === null) return redirect('/sign-in');
const { invitation, user } = await auth.invitations.acceptAs({ code, user: viewer.user });
```

No password is asked, `create` does not run, nothing of the user changes and no
session is opened. It claims the invitation under its version, records the user
as `acceptedBy`, then calls `onAccepted`: **your join**. So the same
`onAccepted` serves a new invitee and an existing one.

The call is refused, with nothing written, when:

| Case | Error |
| --- | --- |
| The code names no pending, unlapsed invitation (`reason` as for `preview`), or was replaced by a `resend` meanwhile | `INVITATION_INVALID` |
| The user is deactivated (told apart from nothing, as in `accept`) | `INVITATION_INVALID` |
| The invited address is not this user's (case is ignored; a user of another type, or an unknown id, is the same refusal) | `INVITATION_REFUSED` |
| The user's address is not verified | `INVITATION_REFUSED` |
| `beforeAccept` answers `false` | `INVITATION_REFUSED` |

- **Of concurrent calls, `accept` included, exactly one wins**; the others are
  `INVITATION_INVALID`.
- **If `onAccepted` throws, the claim is released** and its error surfaces:
  the code works again. Only the claim this call made can be released, never
  another's, and once `onAccepted` returned the invitation stays accepted. There
  is no separate release call. A release that fails (a store outage) is a
  `JANUS_INVITATION_RELEASE_FAILED` warning.
- **`user` is who joins: take it from the session.** A user id from a request
  body would let the holder of a code accept for that account.
- Throttle it, as `accept`.

## Errors

| Code | Status | When |
| --- | --- | --- |
| `INVITATION_INVALID` | 400 | `preview`/`accept`/`acceptAs` on a code that names no pending, unlapsed invitation (one code, `reason` says why: `unknown`, `expired`, `accepted` or `revoked`), `accept` for a deactivated user, `accept` that lost a race on the invitation's version, or `accept` whose new user's login is taken (`LOGIN_TAKEN` is never shown); `issue` on an input it cannot keep (`field`) |
| `INVITATION_LIMIT` | 409 | `issue`, or `resend` of a lapsed invitation, into a scope holding `maxPending` invitations (`maxActive`) |
| `INVITATION_NOT_PENDING` | 409 | `resend`/`revoke` on an accepted or revoked invitation |
| `INVITATION_REFUSED` | 403 | `accept` or `acceptAs` refused by `beforeAccept`, or `acceptAs` for a user who does not hold the invited address or has not verified it; nothing was written and the invitation is still pending |
| `INVITATION_PENDING` | 409 | A store refused a write that would make a second pending invitation for a scope and address; a concurrent `issue` won the place first; `issue` retries only while the place frees up or the invitation it replaces moved, and of concurrent issues exactly one wins and the others throw `INVITATION_PENDING` |
| `PASSWORD_REQUIRED` | 400 | `accept` needs a password and got none |
| `PASSWORD_TOO_SHORT`, `USER_INVALID` | 400 | `accept` makes a user: as `signUp` |
| `NOT_FOUND` | 404 | `resend`/`revoke` on an id that is unknown, malformed or of another scope |
| `STORE_FAILED` | 503 | A store could not answer. Never a negative answer |

Every code is in [Errors](errors.md); each message is in
[troubleshooting](../troubleshooting.md#invitations).

## Events

Invitation events go to the block's own `events` listener, never to the
instance's user events: `invitation.issued`, `invitation.resent`,
`invitation.revoked` and `invitation.accepted`. They carry the invitation's id
and scope and who sent it — **never the address or the code**. See
[Invitation events](events.md#invitation-events).

## Traps

- **The code is in the link, nowhere else.** Do not log it, store it, or put it
  in an analytics URL. It is the only credential the invitee has.
- **Authorise the inviter yourself.** `issue` trusts `invitedBy`, and
  `invitedBy: null` too: only code you trust should issue as the system.
- **`invitedBy` is `null` for a system issue.** Code that reads
  `invitation.invitedBy` (a list, an event listener) must handle it.
- **No throttle on `preview` and `accept`.** Rate-limit both.
- **A GET on the accept page spends nothing.** Preview on GET, accept on POST.
- **Handle `signIn`.** It is the answer for a proved user, and for a retry after
  a failed `onAccepted`.
- **`onAccepted` must be safe to run twice for one user** if it can fail half
  way: the invitation is released on a throw, and the retry runs it again.
- **Issuing again revokes the old link.** An inviter who re-invites invalidates
  the e-mail already in the inbox.
- **A proved e-mail is never taken over.** Whoever follows a link to an address
  that already has a proved account is told to sign in; their password is not
  changed.
- **Only a never-proved account is replaced**, and its password, second factor,
  avatar and sessions with it: somebody who signed up with an address they did not own
  loses it to its owner.

## See also

- [Sessions](sessions.md) — what `signedIn` carries and the cookie
- [E-mail flows](email-flows.md) — `proveFirst`, which `accept` runs for an unproved address
- [Migrating invitations](migrating-invitations.md) — the field mapping, the dry run and retention of an import
- [Adapters](adapters.md) — the `InvitationStore` port and `describeInvitationStores`
- [Errors](errors.md) and [events](events.md#invitation-events)
