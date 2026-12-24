# Signing in with an e-mailed code

This page is for signing a user in with a six-digit code sent to their
e-mail: no password needed, and the code proves the address. `janus` issues
and checks the code; **sending the e-mail is yours**.

```ts
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';

async function sendMail(to: string, subject: string, text: string): Promise<void> {
	// your mailer
}

const auth = janus({
	user: z.object({ email: z.email() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

const issued = await auth.signInCode.request('ada@example.com'); // IssuedCode | null
if (issued !== null) {
	await sendMail(issued.email, 'Your sign-in code', `${issued.code} signs you in. It expires in 10 minutes.`);

	// keep issued.challenge with the visitor; on their next request, with the code they typed:
	const signedIn = await auth.signInCode.confirm(issued.challenge, issued.code);
	signedIn.token; // a session, as signIn opens one
	signedIn.user.emailVerified; // true: the code reached the inbox
}
```

A sign-in by code is two requests: one asks for a code and answers the same
page whoever asked, the other takes the code and opens the session. The
words — **one-time code**, **challenge**, **attempt** — are defined in
[the vocabulary](vocabulary.md#identities).

## Which types have it

`signInCode` exists on every user type with an e-mail — the field `email`
names, or a required string field called `email` — **with or without a
password**. A type with no e-mail has no `signInCode`: it is absent from its
type, not failing at run time.

```ts
const clinic = janus({
	users: {
		patient: { schema: z.object({ email: z.email() }), password: { login: 'email' } },
		staff: { schema: z.object({ username: z.string() }), password: { login: 'username' } },
		member: { schema: z.object({ email: z.email() }) }, // no password: signs in by code only
	},
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

clinic.patient.signInCode.request; // exists
clinic.member.signInCode.request;  // exists: see Passwordless types, below
// @ts-expect-error — staff have no e-mail to send a code to
clinic.staff.signInCode;
```

## Requesting a code

```ts
const issued = await auth.signInCode.request(email);
```

`request` looks up the user of this type holding that e-mail — trimmed and
lowercased first, so `'  ADA@example.com '` finds `ada@example.com` — and
issues a code for them:

```ts
interface IssuedCode<U> {
	readonly code: string;      // six digits, '042817': for the e-mail, and nowhere else
	readonly challenge: string; // the secret the code is checked against: for the visitor, never the e-mail
	readonly email: string;     // the address to send the code to, as the user's field holds it
	readonly expiresAt: Date;   // ten minutes from now, by default
	readonly user: U;
}
```

It answers **`null`** when nobody of this type holds that e-mail, when the
user is inactive, and when the value matches a login that only looks like an
e-mail — a username `ada@example.com` on a type whose e-mail is another
field. Nothing is issued, nothing is written. With
[`signUp`](#signing-up-on-the-first-code), an address nobody holds is issued a
code too, and `issued.user` is `null`.

**Never tell the visitor which.** Answer the same page, with the same
headers, whether `request` issued a code or not — "if an account uses that
address, we sent it a code". A different status, body or cookie is an
account-enumeration oracle: it tells anyone who types an address whether it
has an account. When the challenge travels in a cookie, set one on the
`null` path too, with a random value of the same shape, so the headers match
— confirming it is `TOKEN_UNKNOWN`, like any wrong challenge:

```ts
import { randomBytes } from 'node:crypto';

const issued = await auth.signInCode.request(email);
// 32 random bytes, base64url — the shape of a real challenge, which nothing will ever accept
const challenge = issued?.challenge ?? randomBytes(32).toString('base64url');
```

The decoy makes **the request** answer the same; **the confirmation** still
tells, if it answers each refusal as it comes. Anyone can ask a code for an
address, then send a wrong one: a decoy's challenge is `TOKEN_UNKNOWN`, a
real one's is `CODE_INVALID` with `attemptsLeft`. When the addresses of your
users must stay secret, answer every refusal of the code route alike, and
give up `attemptsLeft`:

```ts
import { JanusError } from '@softistx/janus';

try {
	const signedIn = await auth.signInCode.confirm(challenge, code);
	// … set the session cookie, as below
} catch (error) {
	if (error instanceof JanusError && error.code !== 'STORE_FAILED') {
		// one answer for a wrong code, a spent or unknown challenge — a decoy's included
		return Response.json({ code: 'CODE_INVALID' }, { status: 401 });
	}
	throw error; // STORE_FAILED: your 503
}
```

Send the e-mail **after** answering, from a queue or a promise you do not
await: a request that sends an e-mail takes longer than one that does not,
and the time the answer takes would tell what its body does not. The store's
own latency — one write for a code issued, none for `null` — still tells a
patient observer; that limit is stated rather than denied.

Every `request` issues a **new** code with its own challenge, and spends the
earlier ones: only the last code sent works, unless
[`signInCode.live` is `'all'`](#keeping-every-code-live) — see
[attempts](#attempts). How often a code is asked for is limited per address by [the mail
throttle](email-flows.md#requests-that-send-e-mail-are-throttled); limit the
route per client yourself too.

## Requesting a code in two steps

Sending the e-mail after answering hides the mailer's time, not the store's:
`request` looks the address up and writes a code for an account, and stops
at the lookup for nobody. Running all of `request` off the visitor's request
hides that too — but then its `MAIL_THROTTLED` reaches nobody, and the
challenge, which the visitor must keep, is not there to set in a cookie.
`prepare` answers both:

```ts
// in the visitor's request: validated and counted, nobody looked up, a challenge minted
const pending = await auth.signInCode.prepare(email); // MAIL_THROTTLED past the limit: answer 429

// off it — a queue, or a promise you do not await
void pending
	.send() // what request answers: IssuedCode | null, its challenge pending.challenge — and it counts nothing
	.then((issued) => {
		if (issued !== null) return sendMail(issued.email, 'Your sign-in code', `Your code is ${issued.code}.`);
	})
	.catch(reportError);

// the same answer either way, the challenge with it: no decoy to make
// (CHALLENGE and scope as in [As routes](#as-routes), below)
return Response.json(
	{ next: 'code' },
	{ status: 202, headers: { 'Set-Cookie': `${CHALLENGE}=${pending.challenge}; Max-Age=600; ${scope}` } },
);
```

**The challenge is minted before the lookup**, so every visitor gets one,
whoever holds the address. For an address nobody holds, `send()` answers
`null` and the challenge confirms as `TOKEN_UNKNOWN`, exactly as the decoy
did; for an account, the code `send()` issues is checked against it. Until
`send()` has run, the challenge is `TOKEN_UNKNOWN` for an account too — a
visitor who types a code first reads the e-mail first.

`prepare` makes the same store calls whoever holds the address — the
count's, none with the throttle off. `send()` runs **once**: a second call,
or one after a `send()` that failed, is a `TypeError`
(`signInCode.prepare(…).send: already called — …`); prepare again, which
counts again and mints another challenge. The confirmation still tells a
real challenge from a decoy by `attemptsLeft`: answer every refusal alike
where that matters, as [above](#requesting-a-code). The details, shared
with links and password resets, are in
[the e-mail flows guide](email-flows.md#requests-in-two-steps).

## Sending the code by e-mail

Put **the code, and only the code**, in the e-mail — with its lifetime, so
the visitor knows how long they have:

```ts
if (issued !== null) {
	const minutes = Math.round((issued.expiresAt.getTime() - Date.now()) / 60_000);
	void sendMail(
		issued.email,
		'Your sign-in code',
		`Your code is ${issued.code}. It expires in ${minutes} minutes.\n` +
			'If you did not ask for it, ignore this e-mail: nobody can sign in without it.',
	);
}
```

**No link, and no challenge.** A link carrying the challenge would put it in
the mailbox beside the code — whoever reads the e-mail would hold both
halves — and in every server log and proxy the link crosses. A [sign-in link](magic-link.md)
is another flow, with a token of its own: here the code is typed into the
page that asked for it, so the sign-in completes in the browser that started
it.

Send it to `issued.email`, not to what the visitor typed: it is the address
the user's field holds, as they registered it.

[`@softistx/janus-mail`](https://github.com/softistx/janus/tree/develop/packages/janus-mail)
sends this e-mail ready-made, in English and French, over any `@softistx/mail`
transport. It takes the whole `IssuedCode` and reads only `code` and
`email`: the challenge never reaches the e-mail, nor a template of yours.

```ts
if (issued !== null) await mail.signInCode(issued, { locale: 'fr-CA' }); // the recipient's locale: sent in fr
```

Its send rejects with the mailer's `MailFailure` when the transport fails, so the `void sendMail(…)` above
does not carry over: to send after the answer, hand `mail.signInCode` to a
queue that awaits it and retries a `MailFailure` — a promise nobody awaits
turns an outage into an unhandled rejection.

## Keeping the challenge with the visitor

**The challenge is a secret.** The code alone signs nobody in: it is checked
against the challenge, and only its hash is stored, keyed by the challenge.
Whoever holds the challenge needs only the six digits, so keep it where the
visitor's next request presents it, and nowhere else:

- **a short-lived cookie** — `HttpOnly`, `Secure`, `SameSite=Strict`, a
  `Path` covering only the code route, and a `Max-Age` ending at `expiresAt`;
- or **the body of the code form** — a hidden field of the page that asks
  for the code;
- or, for a bearer client, the body of the answer, which it sends back with
  the code.

**Never in the e-mail, never in a URL** — a query string reaches server logs,
proxies, the browser's history and the `Referer` header — **and never in a
log**. Log the user's id if you need to. The challenge is stored only as its
hash, like a session token, so the store cannot give it back either.

A challenge belongs to the user type that issued it: confirm a patient's
challenge with `clinic.patient.signInCode.confirm`. Another type's `confirm`
answers `TOKEN_UNKNOWN` and compares no code — but it has already cost one of
the challenge's five attempts, because the attempt is counted before the type
is known. The challenge is left for its own type, with one attempt fewer, and
the fifth such call spends it, as a fifth wrong code would.

## Confirming the code

```ts
const signedIn = await auth.signInCode.confirm(challenge, code);
// { status: 'signedIn', user, session, token }: the session is open
```

`confirm` checks the code against its challenge, spends the challenge, marks
the user's e-mail verified — the code reached the inbox — and opens a
session: the same `SignedIn` that `signIn` answers.

### Attempts

A challenge takes **five attempts**. Every call to `confirm` counts one, in
one write to the store, **before the code is compared** — a code that is not
six digits, a code that races another: each costs an attempt. `attemptsLeft`
counts down `4, 3, 2, 1, 0`; the fifth wrong code spends the challenge, and
the next call is `TOKEN_SPENT`, even with the right code.

```ts
import { TokenError } from '@softistx/janus';

try {
	await auth.signInCode.confirm(challenge, code);
} catch (error) {
	if (error instanceof TokenError && error.code === 'CODE_INVALID') {
		error.attemptsLeft; // 4 after the first wrong code; 0 once the challenge is spent
	}
	throw error;
}
```

Five attempts at a million values is a one-in-200,000 chance per challenge.
Codes sent at once past the fifth attempt are all refused, the right one
included: the store counts, and nothing reads the count before writing it.

**By default, at most one code is live per user.** A `request` issues its code,
then spends every other challenge of the user, so the code in an earlier e-mail
answers `TOKEN_SPENT` — only the last one works (`signInCode: { live: 'all' }`
[changes that](#keeping-every-code-live)):

```ts
const first = await auth.signInCode.request(email);
const second = await auth.signInCode.request(email); // the visitor asked again
await auth.signInCode.confirm(first.challenge, first.code);   // TOKEN_SPENT
await auth.signInCode.confirm(second.challenge, second.code); // signed in
```

Requests that arrive at once cannot each keep a code: each spends the others'
once it issued its own, so at most one survives — sometimes none, and the
visitor asks again. Guesses therefore never run against two live challenges.

**`request` is throttled per address.** A new challenge takes only a new
`request`, and each one sends an e-mail and, by default, cancels the code before
it, so past five requests for one address in a 10-minute window `request` throws
`MailThrottledError` (`MAIL_THROTTLED`) and issues nothing — no challenge is
minted, a refused request spends and rotates nothing, and the code last sent
still works until it expires, even when somebody else's request caused it. The address is counted before
anything is looked up, so an address nobody holds is counted and refused
alike; under the limit it still answers `null`. This flow counts on its own:
a loop on `magicLink.request` never shuts it. Answer it with a 429 and
`Retry-After`:

```ts
import { MailThrottledError } from '@softistx/janus';

try {
	const issued = await auth.signInCode.request(email);
	// …send the e-mail from `issued`, whether or not there is one to send
} catch (error) {
	if (error instanceof MailThrottledError) {
		return Response.json(
			{
				error: 'too many e-mails — the last one we sent still works; use it, or wait',
				retryAfter: error.retryAfter,
			},
			{ status: 429, headers: { 'retry-after': String(error.retryAfter) } },
		);
	}
	throw error;
}
```

With several user types the message is prefixed with the type, as in
`patient.signInCode.request: too many e-mails asked for this address — the last
one sent still works; use it, or wait for the next window`. Somebody who knows
an address cannot shut its e-mailed sign-in: the last code they caused to be
sent still works, and they can only fill the inbox, five per window. Tell the
visitor to use the last e-mail they received, or to wait `retryAfter` seconds.
`janus` never sees IP addresses, so one client asking for many addresses is
not counted: add a per-IP ceiling with `@softistx/redis` rate limits
([example](email-flows.md#requests-that-send-e-mail-are-throttled)).

### Lifetime

A challenge lives **ten minutes** unless `tokens.signInCode` says otherwise,
and is `TOKEN_EXPIRED` after that. Ten minutes is time for an e-mail to
arrive and be read; a longer window is a longer life for a stolen challenge.

```ts
janus({ ..., tokens: { signInCode: '15m' } });
```

Keep the mail window (`mail.throttle.window`, `'10m'` by default) no longer
than the lifetime: with `tokens.signInCode: '5m'` the last code can expire
before the window ends, and the visitor has none live until it does.
### The e-mail is verified

A user whose `emailVerified` was `false` has it `true` once `confirm`
succeeds, and their `version` moves: the code proves the address as a
verification link would, and a [`user.emailVerified` event](events.md) is
sent. A user already verified is not written, and nothing is sent.

**An e-mail proved for the first time drops the password and the second
factor, signs out every session and revokes every API key** before the new one opens: the proof
can land on an account someone else registered, with a password — and maybe
a second factor — of theirs. `user.passwordChanged` follows
`user.emailVerified` when a password was dropped, then
`user.secondFactorDisabled` when an active factor was; an e-mail already
verified changes nothing. The details are in
[the sign-in link guide](magic-link.md#an-account-someone-else-registered):
the same holds for a code.

### A second factor is still asked for

The code proves the e-mail, not the second factor. With `janus({ secondFactor })`,
a user whose e-mail was already verified and whose factor is active gets
**no session from the code**: `confirm`
answers a challenge, exactly as `signIn` does with a password, and
[`secondFactor.confirm`](second-factor.md#confirming-the-code-at-sign-in)
redeems it with the code of their authenticator app — or
[`secondFactor.recover`](second-factor.md#signing-in-with-one) with a
recovery code, when their phone is gone.

```ts
const result = await auth.signInCode.confirm(challenge, code);
switch (result.status) {
	case 'signedIn':
		// result.token, result.session: set the cookie
		break;
	case 'secondFactor':
		// result.challenge: a new challenge, for secondFactor.confirm — keep it as you kept this one
		break;
}
```

`confirm` answers `SignInResult` on a type whose `signIn` does — a type with
a password, in an instance given a `secondFactor` — and reading `token`
before narrowing on `status` is a compile error there. Anywhere else it
answers `SignedIn`.

### The device

With [`janus({ devices })`](devices.md), `confirm` takes the device token
the client holds as its third argument, and tells a sign-in from a new
device as `signIn` does:

```ts
const signedIn = await auth.signInCode.confirm(challenge, code, { device: cookie ?? null });
// { status: 'signedIn', …, newDevice, deviceToken }: keep deviceToken in the device cookie
```

A new device sends `user.newDeviceSignedIn` — last, after the events a first
proof of the e-mail sends. When `confirm` answers a second factor's
challenge, the challenge carries no device: give it again to
`secondFactor.confirm`. Without `{ device }`, nothing is tracked.

### What `confirm` refuses

| Rejects with | When | What to do |
| --- | --- | --- |
| `CODE_INVALID`, with `attemptsLeft` | the code does not match, or is not six digits. Message: `signInCode.confirm: the code does not match, or was already used` | ask again while `attemptsLeft > 0`; at `0` the challenge is spent: request a new code |
| `TOKEN_UNKNOWN` | no such challenge — a typo, another user type's, one whose user was deleted, or one a store's TTL already dropped. Another type's challenge still loses one of its attempts, and its fifth spends it | request a new code |
| `TOKEN_SPENT` | the challenge already signed someone in, its attempts ran out, or a newer `request` for the same user spent it — only the last code sent works (under `signInCode.live: 'all'`, it is another code confirmed that spends it) — or a move of the user's e-mail did, or `revokeEmailSignIns`, or, for a sign-up code, a code or link of the address was confirmed first | request a new code, and use the latest e-mail |
| `TOKEN_EXPIRED` | `expiresAt` has passed | request a new code |
| `TOKEN_STALE` | the user's e-mail is not the one the code was sent to: written outside janus, or moved while a `request` was in flight. Message: `signInCode.confirm: the code was sent to an e-mail the user no longer has`. The challenge is spent | request a new code, to the current address |
| `USER_INACTIVE` | the user was deactivated since the code was sent. The challenge is spent | answer 403 |
| `VERSION_CONFLICT` | rare: another write to the user landed while `confirm` marked the e-mail verified. The challenge is spent | request a new code |

Every refusal is a `TokenError` but `USER_INACTIVE`, a `UserInactiveError`;
with several user types the message starts with the type:
`patient.signInCode.confirm: …`. The `TOKEN_*` messages name the challenge —
`no such challenge`, `the challenge was already used`, `the challenge has
expired`. Every call may also reject with `STORE_FAILED`: your 503, never a
401. [Troubleshooting](../troubleshooting.md#sign-in-codes) has each message
with its cause.

## Passwordless types

A user type with an e-mail and **no `password`** signs in by code alone.
Create its users with `create` — `signUp` and `signIn` need a password, and
do not exist on it:

```ts
import { z } from 'zod';
import { createMemoryStores, janus } from '@softistx/janus';

const auth = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	store: createMemoryStores(), // no password: no hasher needed
});

await auth.create({ email: 'ada@example.com', name: 'Ada' });

const issued = await auth.signInCode.request('ada@example.com');
if (issued !== null) {
	const signedIn = await auth.signInCode.confirm(issued.challenge, issued.code);
	signedIn.user.hasPassword; // false
}
```

A passwordless type with an e-mail has a second factor too (its e-mail names
the entry in the authenticator app), so in an instance given a `secondFactor`
its `confirm` answers `SignInResult` like a password type's: narrow on
`status`:

```ts
const clinic = janus({
	users: {
		patient: { schema: z.object({ email: z.email() }), password: { login: 'email' } },
		member: { schema: z.object({ email: z.email() }) },
	},
	store: createMemoryStores(),
	hasher: scryptHasher(),
	secondFactor: { issuer: 'Clinic', keys: [{ id: '2026-09', key: process.env.TOTP_KEY ?? '' }] },
});

const member = await clinic.member.signInCode.confirm(challenge, code);
if (member.status === 'signedIn') member.token; // SignInResult: narrow first
const patient = await clinic.patient.signInCode.confirm(challenge, code);
if (patient.status === 'signedIn') patient.token; // the same for a password type
```

A user of a type **with** a password can sign in by code too, whether or not
they ever set one: `create` a user with no password, and the code is how
they get in until `setPassword`.

## Signing up on the first code

For one form that both signs in and signs up, opt in: a code is then issued for
an address nobody holds, and **the first `confirm` creates the user**. No user
is written by a request, so an address somebody merely typed leaves no account
behind.

```ts
const auth = janus({
	user: z.object({ email: z.email(), name: z.string().optional() }),
	store: createMemoryStores(),
	signInCode: { signUp: true },
});

const issued = await auth.signInCode.request('new@example.com');
if (issued !== null) {
	issued.user; // null: nobody holds the address
	await sendMail(issued.email, 'Your code', `Your code is ${issued.code}.`);

	const signedIn = await auth.signInCode.confirm(issued.challenge, issued.code);
	signedIn.created; // true: this call created the user
	signedIn.user.emailVerified; // true: the code reached the inbox
}
```

With several user types, `signUp` belongs to a type — `users: { member: {
schema, signInCode: { signUp: true } } }` — while `live` stays on the instance.
It is off by default, and [`magicLink.signUp`](magic-link.md#signing-up-on-the-first-link)
is set apart from it.

- **The schema must accept the address alone**, and the type's login must be its
  e-mail (or the type has no password). Otherwise it is a compile-time refusal on
  `signUp`, and a login naming another field is also a `TypeError` at wiring.
- **A new address is checked strictly before anything is mailed.** It is trimmed
  and lowercased once, and that one spelling is mailed, counted by the mail
  throttle and given to the new user: it is what `issued.email` answers.
  `request` answers `null`, with no e-mail and no token, unless it has one `@`,
  something before it, a domain of non-empty labels and at most 254 characters,
  holds no whitespace, control or invisible character and none of
  `<>(),;:"[]\`, is in the Unicode NFKC form, and is accepted and kept as given
  by the type's schema. A mailer reads some of the refused spellings as another
  mailbox, which would have escaped that mailbox's limit. Provider aliases
  (`ada+1@…`) are addresses of their own, each with its own limit: limit the
  route per client too. An address somebody holds is not checked again.
- **Give the e-mail field a strict, synchronous check** (`z.email()`), one that
  never throws. The schema runs only for an address nobody holds: a refinement
  that is slow or throws would tell a free address from a held one ([`prepare`](#requesting-a-code-in-two-steps)
  hides it). And with a plain `z.string()`, a password `signUp` can store a
  spelling a mailer reads as somebody else's mailbox; that account then holds it,
  and its codes are mailed there.
- **The request writes no user.** Its token is held under a keyed hash of the
  type and the address, never the address as an id.
- **The request answers the same** for an address held and one that is free: a
  code to send either way. `null` is left for an inactive holder and a refused
  address. Word the e-mail so that it fits both.
- **`confirm` creates the user** from `{ [email]: address }`, e-mail proved, in
  one write, with no password. Two confirmations at once create one user. The
  event is `user.created` alone.
- **If somebody took the address meanwhile** — `create`, `signUp`, a social
  sign-in — `confirm` signs that holder in and answers `created: false`, under
  the same rules as any code: an inactive user is refused, a [first
  proof](#the-e-mail-is-verified) drops a password and the sessions of an
  unproved address, and a [second factor](#a-second-factor-is-still-asked-for) is
  still asked for.
- **Attempts, lifetime, the mail throttle and `live`** work as for a holder:
  five guesses per code, so at most 25 per address per 10-minute window with the
  default throttle. With `mail: { throttle: false }` nothing bounds the total: a
  limit of your own in its place must count the address trimmed and lowercased,
  and refuse when it cannot count. A
  wrong code creates nobody.
- **A code or link confirmed ends every sign-up token of its address stored at
  that moment**, of both kinds, before the session opens: a
  [link](magic-link.md) sent before the account existed does not outlive the
  code that created it, nor the reverse. A `request` in flight can write one
  after, and a `request` alone ends nothing of the other kind. If the store
  cannot spend them, `confirm` rejects with `STORE_FAILED` and opens no session;
  the user may be written by then, and a new `request` signs them in. `created:
  true` is then never reported and earlier tokens may survive, so hang
  onboarding on the [`user.created` event](events.md), not on `created`.
- **`created`** is on every `confirm` answer of a type that signs up, `true`
  when this call created the user. A new user has no second factor, so `created:
  true` comes with a session.
- A code or link sent before anybody held the address, and spent by no
  confirmation since, stays usable until it lapses, and creates the user again
  after they are **deleted**: whoever holds it reads that inbox. To keep
  somebody out, deactivate them or refuse the address in the `signUp` function,
  then call [`revokeEmailSignIns`](users.md#ending-what-was-e-mailed--revokeemailsignins);
  deleting them alone does neither.

### Answer every refused confirmation alike

What `confirm` refuses with tells what the address is. A wrong code is
`CODE_INVALID` carrying the holder's `userId`, or an empty one for a new
address, and a decoy challenge made for a `null` request — an inactive holder or
a refused address — is `TOKEN_UNKNOWN`. Catch the refusals of the route and answer them all the same
way, as [above](#requesting-a-code), and never send `error.userId` or
`error.attemptsLeft` to the visitor.

### Refusing a creation

`signUp` also takes a function, asked at `confirm` once the inbox is proved and
just before the user is written — never for an address somebody holds:

```ts
signInCode: {
	signUp: ({ email, userType }) => !email.endsWith('@acme.example'),
},
```

**Only `true` creates.** Anything else refuses with `TOKEN_UNKNOWN`, the answer
of a challenge that does not exist. An error the function throws reaches the
caller of `confirm` as thrown, when you choose to say more — it then tells that
the address is free. The code is spent either way. `email` is trimmed and
lowercased.

The request is not asked: an address your function will refuse is still sent a
code.

## A code by phone

A type that names a phone field has `phoneCode` beside `signInCode`: the same
six digits, five attempts and ten minutes, sent to a phone number by your own
SMS provider — and the number, not the e-mail, is what the code proves.

```ts
const issued = await auth.phoneCode.request('+237 600 000 001'); // IssuedPhoneCode | null
```

**By default one code is live per user across both channels**: a `request` on
either spends the other's (under [`live: 'all'`](#keeping-every-code-live), the
code confirmed spends them instead). A challenge from one channel is
`TOKEN_UNKNOWN` on the other's `confirm`. [The phone code guide](phone-code.md)
has the rest.

## Keeping every code live

With one live code, a second `request` — a double click on "send again", two
tabs, or a stranger who knows the address — cancels the code the visitor is
about to type. `live: 'all'` keeps every code usable:

```ts
const auth = janus({ ...config, signInCode: { live: 'all' } });

const first = await auth.signInCode.request(email);
const second = await auth.signInCode.request(email); // asked again
await auth.signInCode.confirm(first.challenge, first.code);   // signed in
await auth.signInCode.confirm(second.challenge, second.code); // TOKEN_SPENT
```

(Each `request` answers `null` for an address nobody holds; narrow it as
above.)

- **The first code confirmed spends the user's other codes**, before the
  session opens. Of the user's own tokens, only codes: a
  [sign-in link](magic-link.md) is set by `magicLink.live`, on its own. On a
  type with `signUp`, it also spends what was sent to the address before the
  user existed, links included, whatever `live` says. A store that cannot spend
  them answers `STORE_FAILED` and opens no session.
- **A code still works only with its own challenge.** Keep the challenge of the
  last request in the cookie or the form, as before, and a visitor who types the
  code of an earlier e-mail is refused `CODE_INVALID`, at the cost of one
  attempt. Accepting any of them means keeping each challenge.
- **Each challenge keeps its own five attempts.** A guess is compared with one
  challenge's code only, so it is one chance in a million whatever `live` says,
  and the number of guesses is five per code issued, as with `'latest'`: at most
  25 per address per 10-minute window with the default [mail
  throttle](email-flows.md#requests-that-send-e-mail-are-throttled).
- **The mail throttle bounds how many are live**: `attempts × (⌈lifetime /
  window⌉ + 1)` per address, the windows being fixed. With the defaults, 10
  codes (and 15 links, at 15 minutes); a type with a phone too counts the number
  apart, so as many again. **With `mail: { throttle: false }` nothing bounds
  it**, neither the live codes nor the guesses: count requests per address
  yourself.
- **A code somebody else asked for stays live** until it lapses or the user
  signs in with one: a `request` by the user no longer cancels it.
- **Two different codes confirmed at the same instant can both sign in.** Each
  is in the hands of whoever reads the address.
- **What refuses a code still refuses it**: a deactivated user
  (`USER_INACTIVE`), an address written outside janus (`TOKEN_STALE`), a
  user deleted. A deactivation and such a write refuse the code rather than
  spend it, so under `'all'` several codes work again if, within their
  lifetime, the user is reactivated or the address is written back. A move by
  `update` or `changeEmail.confirm` [spends those issued to the user](users.md#moving-the-e-mail-ends-what-was-e-mailed),
  not a sign-up code. Call
  [`revokeEmailSignIns(email)`](users.md#ending-what-was-e-mailed--revokeemailsignins)
  to spend them where that matters.

The setting covers [phone codes](phone-code.md) too, which are of the same kind:
on a type with both, a code confirmed by phone spends the e-mailed ones and the
reverse. A type cannot set it apart.

## Options

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `signInCode.live` (`SignInCodeConfig`) | `'latest' \| 'all'` | `'latest'` | Whether a `request` spends the codes sent before, e-mailed and phone alike: [keeping every code live](#keeping-every-code-live). Anything else is refused at wiring with a `TypeError` — `janus: signInCode.live must be 'latest' or 'all'` |
| `signInCode.signUp` (per user type) | `boolean \| EmailSignUpCheck` | `false` | Whether an address nobody holds is issued a code, and created when it is confirmed: [signing up on the first code](#signing-up-on-the-first-code) |
| `tokens.signInCode` | `Duration` | `'10m'` | How long a challenge — and so its code — can be confirmed |
| `email` | a field name | `'email'` | The field the code is sent to, and looked up by, per type |

```ts
janus({
	user: z.object({ contact: z.email() }),
	email: 'contact', // request() looks up, and answers, this field
	store: createMemoryStores(),
	tokens: { signInCode: '5m' },
});
```

A `tokens.signInCode` that is not a duration is refused when `janus()` is
called, with a `TypeError`: `janus: tokens.signInCode: "<value>" is not a
duration; …`. The code is always six digits and a challenge always takes
five attempts; neither is configurable.

## As routes

A fetch-style pair of handlers — the shape Bun and most frameworks hand
you. The challenge travels in a cookie scoped to the code route;
[`@softistx/janus-hono`](https://github.com/softistx/janus/blob/develop/packages/janus-hono/docs/guide/routes.md#a-code-sent-by-e-mail)
has the same in Hono.

```ts
import { randomBytes } from 'node:crypto';
import { JanusError, TokenError } from '@softistx/janus';

const CHALLENGE = 'sign-in-code';
const scope = 'Path=/sign-in/email; HttpOnly; Secure; SameSite=Strict';

export async function requestCode(request: Request): Promise<Response> {
	const { email } = (await request.json()) as { email: string };
	const issued = await auth.signInCode.request(email);
	if (issued !== null) {
		void sendMail(issued.email, 'Your sign-in code', `Your code is ${issued.code}.`); // not awaited
	}
	// the same answer either way: a decoy challenge when nobody holds the e-mail
	const challenge = issued?.challenge ?? randomBytes(32).toString('base64url');
	return Response.json(
		{ next: 'code' },
		{ status: 202, headers: { 'Set-Cookie': `${CHALLENGE}=${challenge}; Max-Age=600; ${scope}` } },
	);
}

export async function confirmCode(request: Request): Promise<Response> {
	const { code } = (await request.json()) as { code: string };
	const challenge = request.headers
		.get('cookie')
		?.match(new RegExp(`(?:^|;\\s*)${CHALLENGE}=([^;]+)`))?.[1];
	if (challenge === undefined) return Response.json({ code: 'TOKEN_UNKNOWN' }, { status: 400 });

	try {
		const signedIn = await auth.signInCode.confirm(challenge, code);
		const headers = new Headers();
		headers.append('Set-Cookie', auth.cookie.serialize(signedIn.token, signedIn.session));
		headers.append('Set-Cookie', `${CHALLENGE}=; Max-Age=0; ${scope}`);
		return Response.json({ id: signedIn.user.id }, { headers });
	} catch (error) {
		if (error instanceof TokenError && error.code === 'CODE_INVALID') {
			return Response.json({ code: error.code, attemptsLeft: error.attemptsLeft }, { status: 401 });
		}
		if (error instanceof JanusError && error.code === 'USER_INACTIVE') {
			return Response.json({ code: error.code }, { status: 403 });
		}
		if (error instanceof JanusError && error.code !== 'STORE_FAILED') {
			return Response.json({ code: error.code }, { status: 400 }); // TOKEN_*: request a new code
		}
		throw error; // STORE_FAILED: your 503
	}
}
```

`Max-Age=600` is the default ten minutes, written out so the decoy and the
real cookie are the same header; derive it from `tokens.signInCode` if you
change that. A wrong code leaves the cookie in place, so the visitor types
it again. These routes answer `attemptsLeft`, so the code route tells a
decoy from a real challenge; where that matters, use
[one answer for every refusal](#requesting-a-code) instead. With a `secondFactor` configured, narrow `confirm`'s answer on
`status` before reading `token`, and hand the new challenge on to
[the second factor's route](second-factor.md#a-sign-in-with-a-code-as-routes).

## In a test

No mailbox needed: `request` answers the code it would have sent.

```ts
import { expect, it } from 'bun:test';
import { z } from 'zod';
import { createMemoryStores, fixedClock, janus } from '@softistx/janus';

it('signs in with the e-mailed code, and not after ten minutes', async () => {
	const clock = fixedClock(Date.UTC(2026, 0, 1));
	const auth = janus({ user: z.object({ email: z.email() }), store: createMemoryStores(), clock });
	await auth.create({ email: 'ada@example.com' });

	const issued = await auth.signInCode.request('ada@example.com');
	if (issued === null) throw new Error('expected a code');
	expect((await auth.signInCode.confirm(issued.challenge, issued.code)).user.emailVerified).toBe(true);

	const late = await auth.signInCode.request('ada@example.com');
	if (late === null) throw new Error('expected a code');
	clock.advance(10 * 60_000);
	await expect(auth.signInCode.confirm(late.challenge, late.code)).rejects.toMatchObject({
		code: 'TOKEN_EXPIRED',
	});
});
```

## Signatures

```ts
interface SignInCodeApi<U, Answer = SignedIn<U>> {
	readonly signInCode: {
		request(email: string): Promise<IssuedCode<U> | null>;
		prepare(email: string): Promise<PreparedCode<U>>;
		confirm(challenge: string, code: string, options?: SignInOptions): Promise<Answer>;
	};
}

interface PreparedCode<U> {
	readonly challenge: string;                // for the visitor, now: the one send() issues the code under
	send(): Promise<IssuedCode<U> | null>;     // once: a second call is a TypeError
}
```

On a type with `signInCode.signUp`, `request` and `send` answer
`IssuedCode<U | null>`, and `confirm` answers `Answer & { created: boolean }`.

`Answer` is `SignInResult<U>` on a type with a password or an e-mail in an
instance given a `secondFactor`, and `SignedIn<U>` everywhere else. `IssuedCode`,
`PreparedCode`, `SignInCodeApi` and `SignInOptions` are exported from
`@softistx/janus`, as types; `SignInOptions` is `{ device?: string | null }` — see
[devices](devices.md#giving-a-sign-in-the-device).

## See also

- [Codes sent to a phone](phone-code.md) — the same sign-in on a phone number, sent by SMS or any channel
- [The second factor](second-factor.md) — the challenge `confirm` answers for a user whose factor is active
- [Sign-in links](magic-link.md) — the same sign-in with a link instead of a code: nothing to type, on whichever device opens it
- [E-mail verification and password reset](email-flows.md) — the other flows that send an e-mail, and `TOKEN_STALE`
- [Sessions](sessions.md) — the cookie the session is sent in
- [Devices](devices.md) — the `device` `confirm` takes, and the notice of a new one
- [Errors](errors.md) — every code and its status
- [`@softistx/janus-telemetry`](https://github.com/softistx/janus/blob/develop/packages/janus-telemetry/docs/guide/tracing.md#a-code-sent-by-e-mail) — the events a sign-in by code writes
- [Troubleshooting](../troubleshooting.md#sign-in-codes) — by the message you see
