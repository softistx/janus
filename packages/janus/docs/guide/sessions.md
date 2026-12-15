# Sessions

This page is for everything after a user has signed in: finding who a request
belongs to, the session cookie, renewal, signing out, and testing expiry.
Signing up and signing in are on the [users](users.md) page; signing in a
user your application proved itself — accepting an invitation — is
[below](#signing-in-on-your-own-proof--signinproven).

```ts
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';

const auth = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

export async function me(request: Request): Promise<Response> {
	const current = await auth.authenticate(request);
	if (current === null) return new Response(null, { status: 401 });

	const headers = new Headers();
	if (current.renewed) {
		headers.set('Set-Cookie', auth.cookie.serialize(current.token, current.session));
	}
	return Response.json({ id: current.user.id, email: current.user.email }, { headers });
}
```

## `authenticate`

```ts
authenticate<T extends User['type'] = User['type']>(
	request: RequestLike,
	options?: { readonly type?: T; readonly apiKey?: false },
): Promise<Authenticated<Extract<User, { type: T }>> | null>;
// With `apiKey: true` (an instance wired with `apiKeys`): a Principal.
authenticate<T extends User['type'] = User['type']>(
	request: RequestLike,
	options: { readonly type?: T; readonly apiKey: true },
): Promise<Principal<Extract<User, { type: T }>> | null>;

interface Authenticated<U> {
	readonly user: U;
	readonly session: Session;  // the stored session, without its token hash
	readonly token: string;     // the token the request presented
	readonly renewed: boolean;  // true when this call moved session.expiresAt
	readonly via: 'session';    // what tells it from an API key's principal, `Principal`
}
```

`Principal<U>` is `Authenticated<U> | KeyAuthenticated<U>`; narrow on `via`.
A `KeyAuthenticated` (`via: 'apiKey'`) has `apiKey`, `session: null`,
`renewed: false`: nothing was signed in, so nothing is fresh. `authenticate`
answers `Authenticated` unless called with `apiKey: true`; **without it, a
key-shaped bearer answers `null`**, so existing routes never take a key
([API keys](api-keys.md#accepting-a-key)).

`request` is a `Request`, a `Headers`, anything with `headers` (a Node
`IncomingMessage`), or a plain header record:

```ts
await auth.authenticate(new Headers({ authorization: `Bearer ${token}` }));
await auth.authenticate({ 'x-session-token': token });
await auth.authenticate({ headers: { cookie: `janus-session=${token}` } });
```

It reads `Authorization: Bearer`, then `X-Session-Token`, then the cookie.
**The first session credential present wins, not the first valid one**: a client that
sends a lapsed bearer beside a live cookie is anonymous. An `Authorization`
header of another scheme (`Basic`) is not a session credential.

It answers `null` — anonymous — for no session credential, an unknown token, a lapsed
or revoked session, a user deleted or inactive, or a user of another type than
`options.type`:

```ts
const staff = await clinic.authenticate(request, { type: 'staff' }); // a patient's session → null
staff?.user.username; // typed as staff
```

**An outage is not anonymous.** When a store cannot answer, `authenticate`
rejects with `STORE_FAILED` — answer 503. A 401 would sign everybody out during
the outage and send them to a sign-in page that cannot work either:

```ts
import { StoreFailure } from '@softistx/janus';

export async function guarded(request: Request): Promise<Response> {
	try {
		const current = await auth.authenticate(request);
		return current === null ? new Response(null, { status: 401 }) : Response.json(current.user);
	} catch (error) {
		if (error instanceof StoreFailure) return new Response(null, { status: 503 });
		throw error;
	}
}
```

## Lifespan and renewal

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `session.lifespan` | `Duration` | `'7d'` | How long a session lives from when it was opened or last renewed |
| `session.renewAfter` | `Duration \| false` | `'1d'` | Once this much has passed, `authenticate` moves `expiresAt` to a whole `lifespan` from now and answers `renewed: true`. `false`: a fixed lifespan |
| `session.absolute` | `Duration` | none | An absolute cap counted from when the session was opened: past it the session is anonymous however recently it was used, and no renewal goes beyond it. Must be above zero |

A sliding session is written **at most once per `renewAfter`**, not on every
request. When `renewed` is `true`, send the cookie again — its `Expires` moved.
With several user types, each type has its own `session`.

Expiry is decided by the core on every read, not by the store: a store may
still hold a lapsed session, and `authenticate` answers it as anonymous.

### An absolute cap

A sliding session lives as long as it is used. To end every session a fixed time
after its sign-in whatever the activity, set `session.absolute`:

```ts
import { janus } from '@softistx/janus';

const auth = janus({
	user,
	password: { login: 'email' },
	store,
	// 14 days sliding, and never more than 30 days after sign-in.
	session: { lifespan: '14d', renewAfter: '1d', absolute: '30d' },
});
```

- A session older than `absolute` since its `createdAt` is refused by
  `authenticate` (anonymous), by `stepUp.confirm` and by API-key creation, even
  if it was used a minute ago and its `expiresAt` is still ahead. The user signs in again.
- A renewal never moves `expiresAt` past `createdAt + absolute`; the last one
  clamps to the cap, and a session already at its cap is not written again
  (`renewed: false`).
- A new session whose `lifespan` is longer than the cap ends at the cap.
- The cap is read on every request, so adding it applies to sessions already
  open. It is per user type, like the rest of `session`.
- Without the option nothing changes. The stores are not involved: the cap is
  decided by the core, from the `createdAt` every session record already holds.

**Renewal is not freshness.** `session.authenticatedAt` is when the session
last proved who it is — at the sign-in, or since by a
[step-up](step-up.md) — and renewal never moves it. A sensitive route checks
it with `assertFresh(session, '10m')`, which throws `STEP_UP_REQUIRED` for
an older one.

## The cookie

```ts
const auth = janus({
	user: z.object({ email: z.email() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	cookie: { name: 'sid', sameSite: 'strict', domain: 'example.com' },
});

const { session, token } = await auth.signUp({ email: 'ada@example.com', password: 'correct horse' });

auth.cookie.name;                       // 'sid'
auth.cookie.serialize(token, session);  // 'sid=…; Expires=…; Path=/; Domain=example.com; HttpOnly; SameSite=Strict; Secure'
auth.cookie.clear();                    // the same cookie, expired
```

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `name` | string | `'janus-session'` | A cookie-name token: no space, `;` or `=` |
| `domain` | string | none | `Domain=` |
| `path` | string | `'/'` | `Path=` |
| `sameSite` | `'lax' \| 'strict' \| 'none'` | `'lax'` | `SameSite=` |
| `secure` | boolean | `true` | `Secure`. `sameSite: 'none'` requires it |

`HttpOnly` is always set. The cookie methods are synchronous and write
nothing: they build a `Set-Cookie` value for you to send.

## Signing in and out

```ts
export async function signIn(request: Request): Promise<Response> {
	const { email, password } = (await request.json()) as { email: string; password: string };
	const { user, session, token } = await auth.signIn({ email, password });
	return Response.json(
		{ id: user.id, token }, // a native client keeps the token and sends it as a bearer
		{ headers: { 'Set-Cookie': auth.cookie.serialize(token, session) } },
	);
}

export async function signOut(request: Request): Promise<Response> {
	await auth.signOut(request); // false when the request presents no session, or an unknown one
	return new Response(null, { status: 204, headers: { 'Set-Cookie': auth.cookie.clear() } });
}
```

**With `secondFactor` configured, switch on `status` first.** A user whose
second factor is active gets a challenge from `signIn`, not a session — no
`token`, no `session` — and the destructuring above no longer compiles:

```ts
const result = await auth.signIn({ email, password });
if (result.status === 'secondFactor') {
	// keep result.challenge for the next request — never in a URL — and ask for a code
	return Response.json({ next: 'code' });
}
const { user, session, token } = result; // status 'signedIn': as above
```

`secondFactor.confirm(challenge, code)` then answers the same `SignedIn`, and
its session is sent the same way. See
[the second factor](second-factor.md#signing-in-switch-on-status).

**With `janus({ devices })`, a second cookie rides beside the session's.**
A sign-in given `{ device }` answers a `deviceToken` for the client to keep
in a long-lived cookie of its own, apart from the session cookie: it
outlives every session, and a sign-out leaves it, so the device stays
known. `auth.cookie` builds only the session cookie — see
[devices](devices.md#keeping-the-token-the-cookie) for the device cookie.

`signOutEverywhere(user, { except })` revokes every standing session of a
user, but the one named, and answers how many it revoked — "sign out
everywhere else". An `except` that names no session of theirs — an unknown
id, or anything that is not an id at all — keeps none: every session goes,
the current one included.

```ts
const current = await auth.authenticate(request);
if (current !== null) {
	await auth.signOutEverywhere(current.user, { except: current.session.id });
}
```

`issuedBefore` (a `Date`) narrows the call to the sessions **created strictly
before** that instant; a session opened at or after it stands. Use it when the
sign-out may run late — a retried queue job after a credential change — so it
cannot end the sessions the user opened since. An invalid `Date` throws a
`TypeError` rather than end every session.

```ts
// at the credential change: const changedAt = new Date();
await auth.signOutEverywhere(userId, {
	except: currentSessionId,
	issuedBefore: changedAt,
});
```

## Listing and revoking one user's sessions — `auth.sessions`

An admin screen, or a "your devices" page, lists a user's standing sessions and
ends one of them. Give each sign-in a `deviceLabel` — the request's
`User-Agent`, or a name the client sent — and the session records it:

```ts
await auth.signIn({ email, password }, { deviceLabel: request.headers.get('user-agent') ?? undefined });

const sessions = await auth.sessions.list(user); // newest first
// [{ id, createdAt, authenticatedAt, expiresAt, revokedAt: null, device?, lastUsedAt? }]

const revoked = await auth.sessions.revoke(user, sessions[0].id); // true
```

- `list(user)` answers the sessions that are not revoked and not lapsed, newest
  first, without their tokens. `[]` for a user with none.
- `revoke(user, sessionId)` ends one and answers `true`. It answers `false`
  — and revokes nothing — for a session that is not the user's, is already
  revoked or lapsed, or does not exist: a session id taken off a URL cannot
  reach another user's.
- `reauthenticate(user, sessionId, { amr?, at? })` raises one of the user's
  standing sessions after a proof made elsewhere — see
  [below](#carrying-a-proof-made-elsewhere). `true` once written; `false`
  for a session that is not the user's, revoked, lapsed or unknown.
- `device` is the `deviceLabel`, cut at 256 characters. It is the client's
  word: show it, never trust it. It is **not** the `device` token of
  [`janus({ devices })`](devices.md), and needs no such wiring.
- `lastUsedAt` is set when the session opens and moves when `authenticate`
  renews it, which is at most once per `renewAfter`: it is as fresh as that,
  not a per-request timestamp. A session opened before these fields existed
  lists without `device` and `lastUsedAt`.
- `sessions` is a reserved user type name now, as the other keys of the
  `janus()` answer are.
- Both need a sessions store that implements the optional `listUserSessions`
  (the memory store and the Mongo, Drizzle and Redis adapters do); without it
  they throw `UNSUPPORTED`.

`changePassword` leaves other sessions open; call this after it when that is
your policy. `resetPassword.confirm` signs out everywhere on its own, and so
do `signInCode.confirm` and `magicLink.confirm` when they prove an e-mail
never verified, before opening their own session
([why](magic-link.md#an-account-someone-else-registered)).

## Signing in on your own proof — `signInProven`

Some sign-ins are proved by the application, not by janus: a person accepts
an invitation your server issued, and the token they followed is the proof.
`auth.<type>.signInProven(user, options?)` signs that user in and answers
what every other sign-in answers — a `SignedIn`, or a challenge when their
second factor is active.

```ts
signInProven(user: UserRef, options?: ProvenSignInOptions): Promise<SignInResult<User>>
// SignedIn<User> on a type that cannot have a second factor (no password and no e-mail)
```

**It checks no credential: your server carries the proof.** It is a
privileged call, like `setPassword`. Call it only right after verifying a
proof your server issued, and take the id from that proof's own record —
never from the request body, a query string, or a cookie the client wrote.
An id a visitor can choose signs that visitor in as anybody.

### Accepting an invitation

The recipe the call is made for. The invitation is yours: a random token,
stored hashed, used once, with an expiry — the same rules janus applies to
its own links.

```ts
import { createHash, randomBytes } from 'node:crypto';

const hash = (token: string) => createHash('sha256').update(token).digest('base64url');

// Inviting: mail a link of yours to the address — nothing of janus's is sent.
export async function invite(email: string) {
	const token = randomBytes(32).toString('base64url');
	await invitations.insert({ hash: hash(token), email, expiresAt: inSevenDays() });
	await sendMail(email, `Join us: https://app.example/invitation?token=${token}`);
}

// Accepting — from the page's POST, never from the link's GET, which a mail scanner follows.
export async function accept(request: Request): Promise<Response> {
	const body = (await request.json()) as { token: string; password?: string };
	const { token } = body;
	// One conditional write: spent once, and only while it has not expired.
	const invitation = await invitations.spend(hash(String(token)), new Date());
	if (invitation === null) return Response.json({ code: 'INVITATION_INVALID' }, { status: 404 });

	// 1. The address is the invitation's, never the request's. The person may already have an
	// account — findByEmail counts nothing, sends nothing — or gets one, with no password.
	const user =
		(await auth.findByEmail(invitation.email)) ??
		(await auth.create({ email: invitation.email, name: '' }));
	// 2. The invitation reached the inbox: prove the e-mail. On an address never proved this
	// drops whatever someone who signed up with it set — password, second factor, avatar, sessions.
	await auth.verifyEmail.proveFirst(user);
	// 3. Only now the invitee's own password, if your form asks for one: proveFirst would drop it.
	if (typeof body.password === 'string') await auth.setPassword(user, body.password);
	// 4. Last: proveFirst revokes every session, so the new one opens after it.
	const result = await auth.signInProven(user, { device: deviceOf(request) });
	if (result.status === 'secondFactor') {
		// keep result.challenge for the next request — never in a URL — and ask for a code
		return Response.json({ next: 'code' });
	}
	return Response.json(
		{ id: result.user.id },
		{ headers: { 'Set-Cookie': auth.cookie.serialize(result.token, result.session) } },
	);
}
```

**`findOrCreate` is step 1 in one call.** `auth.findOrCreate(invitation.email, () => ({ … }))`
finds the holder or creates the user, losing no race to a second acceptance
of the same invitation, and its `input` may throw to refuse — "a password is
required" — before anything is written
([users](users.md#finding-a-user-or-creating-them--findorcreate)).

**The order is the recipe.** `verifyEmail.proveFirst` (since 0.22) applies
the first proof of the e-mail that a sign-in link would: on an address
never proved, somebody may have signed up with it first, with a password
and a second factor of their own, and `signInProven` alone would leave them
both — and that person's sessions — in place. It drops them and revokes
every session, so it comes **before** `setPassword`, which would otherwise
be erased, and **before** `signInProven`, whose session would otherwise be
revoked. On an address already proved it does nothing. It is privileged as
`signInProven` is: call it on the user your verified invitation names,
never on an id from the request
([e-mail flows](email-flows.md#proving-an-e-mail-on-your-own-proof--provefirst)).

**`findByEmail` works on every type with an e-mail, password or not** —
since 0.21. A type with no password has no `findByLogin`, and must not
declare one just to be looked up: that would open the password and reset
flows on it. It answers whether an account exists, so call it only here,
after the invitation was verified, on the address the invitation holds
([users](users.md#finding-a-user-by-e-mail--findbyemail)).

**Before 0.20 this was `magicLink.request(email)` then `magicLink.confirm`,
at once — use `signInProven` instead.** `request` is counted against the
mail throttle per address, five per 10 minutes by default: anybody asking
five links for the invitee's address made the real acceptance answer
`MAIL_THROTTLED`, with a message about "the last one sent" when nothing had
been sent. `signInProven` counts nothing, sends nothing, and spends nothing:
a link or a code already in the person's inbox still works afterwards.

### Carrying a proof made elsewhere

A person may prove their credentials on one janus instance (an account pool,
say) while the session is opened on another. The second instance would
otherwise record `amr: []` and an `authenticatedAt` of now, and lose what
MFA policy and step-up read. Hand over what the first instance recorded:

```ts
const proved = await accounts.authenticate(request); // the instance that checked the credentials
if (proved === null) return new Response(null, { status: 401 });

const result = await tenant.signInProven(tenantUser, {
	amr: proved.session.amr, // ['pwd', 'otp', 'mfa']
	authenticatedAt: proved.session.authenticatedAt,
	deviceLabel: request.headers.get('user-agent') ?? undefined,
});
```

- `amr` is recorded as given after checking it: a list of
  at most sixteen distinct RFC 8176 methods (`pwd`, `otp`, `hwk`, `user`, `mfa`, … and
  the `fed` and `rec` janus records itself). Anything else is a `TypeError`.
- An `amr` holding `mfa`, or `hwk` with `user` (what `isMultiFactor` reads),
  counts as the second factor: an active factor is **not** asked for again.
  Any other `amr`, or none, still gets the challenge, and the proof's
  `authenticatedAt` is dropped for the session the confirmation opens.
- `authenticatedAt` becomes the session's `authenticatedAt`, which
  `assertFresh` and a step-up read. It must be a valid `Date`, not after
  now, and not older than the session's cap (`absolute`, else `lifespan`):
  a `TypeError` otherwise.
- `deviceLabel` is the label `auth.sessions.list` shows, as on every sign-in: cut at 256 characters (by character, never inside a pair), with control, format (bidi, zero-width) and line-separator characters dropped.
- Any other key is a `TypeError`.
- The session's `amr` and `authenticatedAt` reach OAuth as ever: pass
  `session.amr` as the `amr` of `approve` (or of `approveOptions`), and the
  ID Token's `auth_time` follows the session unless given.

To raise a session that already exists — the person proved themselves again
on the other instance — use `auth.sessions.reauthenticate`:

```ts
const raised = await tenant.sessions.reauthenticate(tenantUser, sessionId, {
	amr: ['otp', 'mfa'], // merged into the session's, as a step-up does
	at: provedAt, // default: now; never earlier than the session already had
});
```

It never extends the session's lifetime (`expiresAt` is untouched), only grows the `amr` and never lowers `authenticatedAt`, and two `reauthenticate` calls racing on one session both land (each re-reads after its write and writes again until its proof is there). That is best effort against a writer that is not this call, such as a step-up confirmation: a stale read can lower the stamp or drop its `mfa`, which only ever makes the person prove themselves again, never grants more.

Options are read as the call's own plain properties: an inherited `amr` (a polluted prototype), a getter and a `Date` or array subclass that lies are not trusted, and the proof is copied before it is checked. It writes what `stepUp.confirm` writes — the session's `authenticatedAt` and
the union of its `amr` and yours — through the store's
`reauthenticateSession`, and answers `false` for a session that is not the
user's, is revoked or lapsed, or does not exist. **It is privileged, like
`signInProven`**: it checks no credential, and no janus transport (Hono, GraphQL, kit) exposes it or `signInProven` — only your server code calls them, with values your server established, never a request's `amr` or time. It needs the sessions store's
`listUserSessions`, like `list` and `revoke`.
`@softistx/janus-telemetry` marks both as proven
(`janus.signIn.proven` on the sign-in, `janus.reauthenticate.proven` on the
`janus.sessions.reauthenticate` span).

### What it does, and what it does not

- **The same ending as every sign-in.** A user whose second factor is active
  gets `{ status: 'secondFactor', challenge }` — the application's proof is
  a first factor — and `secondFactor.confirm` opens the session. Given a
  `device`, it answers `newDevice` and `deviceToken`, and sends
  `user.newDeviceSignedIn` for a device new to the user
  ([devices](devices.md)). `@softistx/janus-telemetry` traces it as
  `janus.<type>.signInProven` and writes `janus.signIn` with
  `janus.signIn.proven: true`.
- **Refused as every sign-in refuses.** An inactive user is `USER_INACTIVE`;
  a malformed id, an unknown one, a deleted user or a user of another type
  is `NOT_FOUND`, as for `get` — never `null`, since a sign-in that found
  nobody must not be read past. Options that are not an object, an unknown
  option, or an invalid `amr` or `authenticatedAt` are a `TypeError`.
- **No e-mail proved.** `emailVerified` stays as it was: the call does not
  know your proof reached the inbox. Nothing is dropped either — unlike a
  first proof by link or code, the password and second factor stay. When
  your proof did reach the inbox, call `verifyEmail.proveFirst` first.
- **No throttle.** Neither the mail throttle nor the sign-in throttle counts
  it, and it restarts neither: a login past its password attempts is still
  throttled for `signIn`. Limit your own acceptance route per client, as
  any route that redeems a token.
- **No route.** `@softistx/janus-hono` and `@softistx/janus-graphql` expose nothing
  for it: the proof is yours, so the route is yours.

## `collectExpired`

```ts
const removed: number = await auth.collectExpired();
```

Deletes lapsed sessions and lapsed one-time tokens, from the stores that keep
them, and answers how many in all. The tokens include the sign-in and mail
throttles' counts, which are ordinary tokens. It runs whichever of the
optional `sessions.deleteExpiredSessions` and `tokens.deleteExpiredTokens` the
stores implement, sessions first, and rejects with `UNSUPPORTED` only when
neither does — a store with its own TTL, such as `@softistx/janus-mongo`'s, does
not implement them. The reference store implements both.

A token is deleted once its `expiresAt` is at or before now, spent or not;
one that has not lapsed is never deleted, so a throttle keeps counting and a
link still redeems until its time is up. After a token is collected, its link
answers `TOKEN_UNKNOWN` rather than `TOKEN_EXPIRED` or `TOKEN_SPENT`, as it
already does on a store with a TTL. A failure in the tokens store, after the
sessions went, is `STORE_FAILED`; both deletions are idempotent, so call it
again.

## Testing expiry

`fixedClock` is shipped for this:

```ts
import { expect, it } from 'bun:test';
import { z } from 'zod';
import { createMemoryStores, fixedClock, janus, scryptHasher } from '@softistx/janus';

it('lapses after seven days', async () => {
	const clock = fixedClock(Date.UTC(2026, 0, 1));
	const auth = janus({
		user: z.object({ email: z.email() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }), // fast in tests; keep the default in production
		clock,
	});
	const { token } = await auth.signUp({ email: 'ada@example.com', password: 'correct horse' });
	const bearer = { authorization: `Bearer ${token}` };

	clock.advance(8 * 24 * 60 * 60 * 1000);

	expect(await auth.authenticate(bearer)).toBeNull();
});
```

## What the session proved — `amr`

`session.amr` lists the RFC 8176 methods the user proved: those of the sign-in,
extended by each successful `stepUp.confirm` or `stepUp.confirmPasskey`.
`session.authenticatedAt` is the time of the last proof. Both are on
`authenticate`'s `session` and on every `SignedIn`. A session stored before
the field existed reads `amr: []`.

| Proof | Adds |
| --- | --- |
| Password (`signIn`, `signUp`) | `pwd` |
| E-mailed code, magic link | `otp` |
| Passkey sign-in (user verified) | `hwk`, `user` |
| App code (TOTP) as second factor or step-up | `otp`, `mfa` |
| Recovery code as second factor | `rec`, `mfa` (not grantable through `federatedAmr`) |
| Passkey as second factor or step-up | `hwk`, `user`, `mfa` |
| Social sign-in | `fed`, plus what the provider's `federatedAmr` grants ([social](social.md)) |
| `signInProven` | nothing, or the `amr` you give it: the proof is yours |
| `sessions.reauthenticate` | the `amr` you give it, merged |

Sessions stored before this change keep `otp` for a recovery code; test for `rec` to spot one.

A second factor adds to its first factor's methods (`['pwd', 'otp', 'mfa']`),
and a step-up adds to the session's (an e-mailed step-up after a password:
`['pwd', 'otp']`). Each value once, in the order proved. The table is
`AMR` in `@softistx/janus`, the one place the mapping lives;
`isMultiFactor(session)` is true when `mfa` was proved, or a user-verified
passkey (`hwk` with `user`).

```ts
import { isMultiFactor } from '@softistx/janus';

const current = await auth.authenticate(request);
current?.session.amr; // ['pwd', 'otp', 'mfa']
current && isMultiFactor(current.session); // true
```

A store of your own writes `SessionRecord.amr` as given and, when
`reauthenticateSession(id, at, amr)` is given an `amr`, replaces it in the same
write (the core passes the union). Without one it stays.

## What is stored

The token is 32 random bytes, handed back once in `SignedIn` and
`Authenticated`. The store holds only its `sha256`, so a dump of the store
cannot be replayed. `Session` is the stored record without that hash: `id`,
`userId`, `authenticatedAt`, `expiresAt`, `revokedAt`, `createdAt`, and
`amr` (see above).

## See also

- [Users](users.md) — `signUp`, `signIn`, the configuration
- [Signing in with an e-mailed link](magic-link.md) — when janus, not your application, proves the person
- [The second factor](second-factor.md) — the challenge `signIn` answers instead of a session
- [Step-up](step-up.md) — proving again who you are, and `assertFresh`
- [Devices](devices.md) — the device cookie beside the session cookie, and a sign-in from a new device
- [E-mail flows](email-flows.md) — verification and password reset
- [Invitations](invitations.md) — `accept` opens a session for an invitee, as `signInProven` does: `signedIn`, `secondFactor`, or `signIn` for an account that already exists
- [Errors](errors.md) — `STORE_FAILED`, `UNSUPPORTED` and the rest
