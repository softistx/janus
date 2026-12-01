# Signing in with a code sent to a phone

This page is for signing a user in with a six-digit code sent to their phone
number: no password needed, and the code proves the number. `janus` issues
and checks the code; **sending it — by SMS or any channel — is yours**.

```ts
import { z } from 'zod';
import { createMemoryStores, janus } from '@softistx/janus';

async function sendSms(to: string, text: string): Promise<void> {
	// your SMS provider
}

const auth = janus({
	users: {
		member: {
			schema: z.object({ phone: z.string(), name: z.string().optional() }),
			phone: { field: 'phone', signUp: true },
		},
	},
	store: createMemoryStores(),
});

const issued = await auth.member.phoneCode.request('+237 600 000 001'); // IssuedPhoneCode | null
if (issued !== null) {
	await sendSms(issued.phone, `${issued.code} is your sign-in code. It expires in 10 minutes.`);

	// keep issued.challenge with the visitor; on their next request, with the code they typed:
	const signedIn = await auth.member.phoneCode.confirm(issued.challenge, issued.code);
	signedIn.token; // a session, as signIn opens one
	signedIn.user.phoneVerified; // true: the code reached the phone
}
```

A sign-in by phone code is two requests: one asks for a code and answers the
same page whoever asked, the other takes the code and opens the session. It is
[the e-mailed code](sign-in-code.md) on a phone number: six digits, five
attempts, ten minutes, one live code per user. The words — **one-time code**,
**challenge**, **attempt** — are defined in
[the vocabulary](vocabulary.md#identities).

## Which types have it

`phoneCode` exists on a user type that **names its phone field** — and on no
other. A field called `phone` is not enough: the option is the opt-in, so a
type that merely stores a number as data keeps a plain field.

```ts
import { scryptHasher } from '@softistx/janus';

const clinic = janus({
	users: {
		member: { schema: z.object({ phone: z.string() }), phone: 'phone' },
		patient: {
			schema: z.object({ email: z.email(), phone: z.string() }),
			password: { login: 'email' },
			phone: 'phone', // beside the e-mail: both codes exist
		},
		staff: { schema: z.object({ username: z.string(), phone: z.string() }), password: { login: 'username' } },
	},
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

clinic.member.phoneCode.request; // exists
clinic.patient.phoneCode.request; // exists, and clinic.patient.signInCode too
// @ts-expect-error — staff have a field called phone, but did not opt in
clinic.staff.phoneCode;
```

With several types, `phone` goes **on each type**. Beside `users` — outside any
type — it is a compile error. With one type, `janus({ user, phone: 'phone' })`
puts `phoneCode` on `auth` itself.

| `phone` | Type | Effect |
| --- | --- | --- |
| `'phone'` | a field name | The field holds the number: a string field of the schema, optional allowed — a user may have none |
| `{ field, signUp? }` | `PhoneConfig` | The same, and `signUp: true` lets a number nobody holds sign up on its first code, see [Signing up on the first code](#signing-up-on-the-first-code) |

```ts
interface PhoneConfig {
	readonly field: string; // a string field of the schema, optional allowed
	readonly signUp?: boolean; // false when absent
}
```

A field that is not a string field of the schema is a compile error,
and a `TypeError` at `janus()` for a JavaScript caller
(`janus: phone: "<name>" …`); a `signUp` that is not a boolean is
`janus: phone.signUp must be a boolean`.

### The number is a login

A user's number is a login of its type, like their e-mail: **unique per
type**, and **stored in [E.164](#the-number-is-normalised)** — `create` and
`update` write `'+237 600 000 001'` as `+237600000001`, so `user.phone` is
always the form it is looked up and sent to, and a second user given the
same number written otherwise collides with `LOGIN_TAKEN`. Writing the same
number in another form is no change: the phone stays verified. A number in
no international form on a user you create or update is `USER_INVALID`, the
same way a request's is.

### Users carry `phoneVerified`

Every user of a phone type has `phoneVerified: boolean` — `false` until a code
sent to the number was confirmed, typed `PhoneProof`:

```ts
const member = await auth.member.create({ phone: '+237600000001' });
member.phoneVerified; // false
```

Only a phone type has it. Its schema **may not declare** a `phoneVerified`
field — a compile error, and `USER_INVALID` (`set by janus, not by a request`)
at run time if a request tries to set it; the schema of any other type may use
that name as its own. **`update` that changes the number makes it unverified
again**: the proof was of the old one.

### It needs a store that keeps the proof

The users store keeps a `phoneVerifiedAt` beside the e-mail's, and says so with
`users.phoneProof: true`. `createMemoryStores()` and `@softistx/janus-mongo`
do. **`@softistx/janus-drizzle` needs `defineJanusTables({ phone: true })`**,
which adds the nullable `phone_verified_at` column — a migration. A phone type
over a store that does not keep it is refused when `janus()` is called, with a
`TypeError`:

```text
janus: the user type "member" configures phone and store.users does not keep phoneVerifiedAt (store.users.phoneProof is not true) — …
```

A store of your own sets `phoneProof: true` and keeps `phoneVerifiedAt`; the
conformance suite checks it with the cases `users.phoneVerifiedAtSlot`,
`users.phoneVerifiedAtAbsent` (skipped, with its reason, on a store without
`phoneProof`), `users.phoneLogin` and `tokens.phoneAddress` — see
[writing an adapter](adapters.md).

## Requesting a code

```ts
const issued = await auth.member.phoneCode.request(phone);
```

`request` looks up the user of this type holding that number and issues a code
for them:

```ts
interface IssuedPhoneCode<Holder> {
	readonly code: string;      // six digits, '042817': for the message, and nowhere else
	readonly challenge: string; // the secret the code is checked against: for the visitor, never the message
	readonly phone: string;     // the number to send the code to, in E.164: '+237600000001'
	readonly expiresAt: Date;   // ten minutes from now, by default
	readonly user: Holder;      // the user — null for a number that signs up, see below
}
```

It answers **`null`** when nobody of this type holds that number and the type
has no `signUp`, and when the user is inactive. Nothing is issued, nothing is
written. With `signUp: true`, `null` is only for an inactive holder: a number
nobody holds is issued a code too.

### The number is normalised

`request` accepts the number as a person types it, and reads it as
[E.164](https://en.wikipedia.org/wiki/E.164), the international form:
separators (spaces, hyphens, dots, parentheses) are stripped, a leading `00`
is read as `+`, and what is left must be a `+` and 8 to 15 digits, the first
not a zero.

```ts
await auth.member.phoneCode.request('+237 600 000 001');
await auth.member.phoneCode.request('00 (237) 600-000-001'); // the same number
await auth.member.phoneCode.request('+237.600.000.001'); // and the same
```

**No national form is read.** Which country `06 12 34 56 78` belongs to is
yours to know: convert it to `+33612345678` before calling, from the country
the visitor picked or your own default. Anything else — `'0612345678'`,
`'ada'`, `'+0237…'`, more than 15 digits — is `USER_INVALID`, **before
anything is counted**, with the field in its issues:

```ts
import { UserInvalidError } from '@softistx/janus';

try {
	await auth.member.phoneCode.request('0612345678');
} catch (error) {
	if (error instanceof UserInvalidError) {
		error.issues; // [{ path: ['phone'], message: 'is not a phone number in international form (E.164)' }]
	}
	throw error;
}
```

The refusal depends on the value's shape alone, so it tells nothing about who
holds a number: answer it as a form error, `400`.

### Never tell the visitor which

**Answer the same page, with the same headers, whether `request` issued a code
or not** — "if a number matches, we sent it a code". A different status, body
or cookie tells anyone who types a number whether it has an account. When the
challenge travels in a cookie, set one on the `null` path too, with a random
value of the same shape — confirming it is `TOKEN_UNKNOWN`, like any wrong
challenge:

```ts
import { randomBytes } from 'node:crypto';

const issued = await auth.member.phoneCode.request(phone);
// 32 random bytes, base64url — the shape of a real challenge, which nothing will ever accept
const challenge = issued?.challenge ?? randomBytes(32).toString('base64url');
```

The decoy makes **the request** answer the same; **the confirmation** still
tells, if it answers each refusal as it comes: a decoy's challenge is
`TOKEN_UNKNOWN`, a real one's is `CODE_INVALID` with `attemptsLeft`. When the
numbers of your users must stay secret, answer every refusal of the code
route alike, and give up `attemptsLeft` — as
[the e-mailed code](sign-in-code.md#requesting-a-code) shows.

Send the message **after** answering, from a queue or a promise you do not
await: an SMS takes longer to send than nothing, and the time the answer takes
would tell what its body does not. The store's own latency — one write for a
code issued, none for `null` — still tells a patient observer; that limit is
stated rather than denied.

Every `request` issues a **new** code with its own challenge and spends the
earlier ones, [of both channels](#the-e-mail-fallback).

### Requesting a code in two steps

Sending after answering hides the provider's time, not the store's. `prepare`
hides the lookup too: it validates and counts the number, looks nobody up and
mints the challenge, so the visitor has it now, whoever holds the number:

```ts
// in the visitor's request: validated and counted, nobody looked up, a challenge minted
const pending = await auth.member.phoneCode.prepare(phone); // MAIL_THROTTLED past the limit: answer 429

// off it — a queue, or a promise you do not await
void pending
	.send() // what request answers: IssuedPhoneCode | null, its challenge pending.challenge — and it counts nothing
	.then(async (issued) => {
		if (issued !== null) await sendSms(issued.phone, `Your code is ${issued.code}.`);
	})
	.catch(reportError);

// the same answer either way, the challenge with it: no decoy to make
return Response.json({ next: 'code' }, { headers: { 'Set-Cookie': `${CHALLENGE}=${pending.challenge}; …` } });
```

`send()` runs **once**: a second call, or one after a `send()` that failed, is
a `TypeError` (`phoneCode.prepare(…).send: already called — …`); prepare
again, which counts again and mints another challenge. Until `send()` has run,
the challenge is `TOKEN_UNKNOWN`. The details, shared with links and password
resets, are in [the e-mail flows guide](email-flows.md#requests-in-two-steps).

## Sending the code

Put **the code, and only the code**, in the message — with its lifetime, so the
visitor knows how long they have:

```ts
if (issued !== null) {
	const minutes = Math.round((issued.expiresAt.getTime() - Date.now()) / 60_000);
	void sendSms(
		issued.phone,
		`${issued.code} is your sign-in code. It expires in ${minutes} minutes. Never share it.`,
	);
}
```

**No link, and no challenge.** The challenge sent beside the code would put
both halves in one message, and a link carrying it would put it in every server
log the link crosses. The code is typed into the page that asked for it, so the
sign-in completes in the browser that started it.

Send it to `issued.phone`, not to what the visitor typed: it is the number in
E.164, the form every SMS provider takes.

**An SMS costs money, and nobody pays it but you.** `janus` throttles requests
[per number](#request-is-throttled-per-number), and never sees IP addresses:
one client asking for a thousand numbers is not counted. Limit the route per
client yourself — a ceiling per IP address and per session, with
`@softistx/redis` rate limits
([example](email-flows.md#requests-that-send-e-mail-are-throttled)) — and
consider a challenge a bot cannot pass before the first request.

## Keeping the challenge with the visitor

**The challenge is a secret.** The code alone signs nobody in: it is checked
against the challenge, and only its hash is stored. Whoever holds the challenge
needs only the six digits, so keep it where the visitor's next request presents
it, and nowhere else: a short-lived `HttpOnly`, `Secure`, `SameSite=Strict`
cookie scoped to the code route with a `Max-Age` ending at `expiresAt`; the
body of the code form; or, for a bearer client, the body of the answer.
**Never in the message, never in a URL, and never in a log.**
[Keeping the challenge](sign-in-code.md#keeping-the-challenge-with-the-visitor)
has the reasons.

A challenge belongs to the user type that issued it, **and to its channel**:

- another type's `confirm` answers `TOKEN_UNKNOWN` and compares no code;
- **an e-mailed code's challenge given to `phoneCode.confirm` is
  `TOKEN_UNKNOWN`, and a phone code's given to `signInCode.confirm` too.**

Either costs one of the challenge's five attempts, because the attempt is
counted before the channel is known; the challenge is left for its own
confirmation, with one attempt fewer.

## Confirming the code

```ts
const signedIn = await auth.member.phoneCode.confirm(challenge, code);
// { status: 'signedIn', user, session, token }: the session is open
```

`confirm` checks the code against its challenge, spends the challenge, marks
the user's phone verified — the code reached it — and opens a session: the same
`SignedIn` that `signIn` answers.

### Attempts

A challenge takes **five attempts**, counted **before the code is compared** —
a code that is not six digits costs one too. `attemptsLeft` counts down
`4, 3, 2, 1, 0`; the fifth wrong code spends the challenge, and the next call
is `TOKEN_SPENT`, even with the right code.

```ts
import { TokenError } from '@softistx/janus';

try {
	await auth.member.phoneCode.confirm(challenge, code);
} catch (error) {
	if (error instanceof TokenError && error.code === 'CODE_INVALID') {
		error.attemptsLeft; // 4 after the first wrong code; 0 once the challenge is spent
	}
	throw error;
}
```

**At most one code is live per user, across both channels.** A phone code and
an e-mailed `signInCode` share one kind of token: a `request` on either issues
its code, then spends every other challenge of the user. The visitor who asked
for a code by phone and then by e-mail has only the e-mail's working:

```ts
const byPhone = await clinic.patient.phoneCode.request(phone);
const byMail = await clinic.patient.signInCode.request(email); // spends byPhone
await clinic.patient.phoneCode.confirm(byPhone.challenge, byPhone.code); // TOKEN_SPENT
await clinic.patient.signInCode.confirm(byMail.challenge, byMail.code); // signed in
```

For a number that signs up and has no user yet, the one live code is the
number's.

### `request` is throttled per number

Each `request` sends a message and cancels the code before it, so past five
requests for one number in a 10-minute window — `janus({ mail: { throttle } })`'s
numbers — `request` throws `MailThrottledError` (`MAIL_THROTTLED`) and issues
nothing: the code last sent still works. The number is counted before anything
is looked up, so a number nobody holds is counted and refused alike. This flow
**counts on its own**: a loop on `signInCode.request` never shuts `phoneCode`,
nor the other way round. Answer it with a 429 and `Retry-After`:

```ts
import { MailThrottledError } from '@softistx/janus';

try {
	const issued = await auth.member.phoneCode.request(phone);
	// …send the message from `issued`, whether or not there is one to send
} catch (error) {
	if (error instanceof MailThrottledError) {
		return Response.json(
			{ error: 'too many codes — the last one we sent still works; use it, or wait', retryAfter: error.retryAfter },
			{ status: 429, headers: { 'retry-after': String(error.retryAfter) } },
		);
	}
	throw error;
}
```

The message is
`phoneCode.request: too many codes asked for this phone number — the last one sent still works; use it, or wait for the next window`,
prefixed with the type when there are several (`member.phoneCode.request: …`).
How the throttle is set and turned off is in
[the mail throttle](email-flows.md#requests-that-send-e-mail-are-throttled).

### Lifetime

A challenge lives **ten minutes** unless `tokens.signInCode` says otherwise —
the same option as the e-mailed code, so one lifetime serves both — and is
`TOKEN_EXPIRED` after that. See
[the e-mailed code's lifetime](sign-in-code.md#lifetime) for keeping the mail
window no longer than it.

### The phone is verified

A user whose `phoneVerified` was `false` has it `true` once `confirm`
succeeds, and their `version` moves. A [`user.phoneVerified` event](events.md)
is sent. A user already verified is not written, and nothing is sent.

**A phone proved for the first time drops the password and the second factor,
removes the avatar, signs out every session and revokes every API key** before
the new session opens, exactly as the first proof of an e-mail does: the proof
can land on an account someone else registered, with a password — and maybe a
second factor — of theirs. `user.phoneVerified` is sent first, then
`user.passwordChanged`, `user.secondFactorDisabled`, `user.avatarRemoved` and
`user.apiKeyRevoked` as they apply. A number already verified changes nothing.
The reasoning is in
[the sign-in link guide](magic-link.md#an-account-someone-else-registered).

**Proving the phone does not prove the e-mail.** `emailVerified` is left as it
was; a type with both proves each by its own code — under the rules of
[two channels](#two-channels-on-one-account), below.

### Proving a number from the account: `changePhone`

`phoneCode.confirm` never proves a number for an account that has another way
in, so the signed-in user proves it from the account, as `changeEmail` does for
an address. A type with a `phone` gains two calls:

```ts
// 1. In a route behind the session: send `code` by SMS to `issued.phone`.
const issued = await auth.patient.changePhone.request(user, '+237 6 00 00 00 02');
await sendSms(issued.phone, `Your code: ${issued.code}`);
// Keep issued.challenge with the visitor (a cookie), as for a sign-in code.

// 2. In the route the user submits the code to, with the same session.
const updated = await auth.patient.changePhone.confirm(request, challenge, code);
updated.phone; // '+237600000002'
updated.phoneVerified; // true
```

- `request` takes the number in E.164 (separators stripped, as `phoneCode`
  reads it), counts against the same per-number bucket as `phoneCode.request`
  and against a per-user bucket of its own, and spends the user's other
  step-up tokens. Asking for the number the user already proved is
  `USER_INVALID`; asking for their current, unproved number is allowed, and
  only stamps it.
- `confirm` needs the session of the user the challenge was issued to: another
  user's session, none, or an e-mailed step-up challenge is `TOKEN_UNKNOWN`,
  and costs an attempt. A wrong code is `CODE_INVALID` with `attemptsLeft`
  (five attempts; the fifth spends the challenge).
- A number another user holds is `LOGIN_TAKEN`, found at `confirm`, which
  spends the challenge.
- **Nothing is purged.** The password, second factor, passkeys and sessions
  stay, which is the point: the number is proved by the account itself. The
  user's pending sign-in codes are spent when the number moved.
- A type with no `phone` has no `changePhone`; calling it anyway is a
  `TypeError`. `user.phoneChanged` is sent with the former number
  (`formerPhone`) when it moved.
- The code is not a step-up: `stepUp.confirm` and `stepUp.confirmPasskey`
  refuse a phone challenge as `TOKEN_UNKNOWN`, and the reverse.

### A factor, a passkey and an unproved number

Since the first proof of a number drops the second factor and the passkeys, a
user never holds one beside a number nobody proved. `PHONE_CHANGE_NEEDS_PROOF`
(`PhoneChangeNeedsProofError`, 409) refuses, with nothing written:

- `update` setting or moving the phone of a user who holds a second factor
  (active or waiting) or a passkey — clearing it is allowed: prove the new number with [`changePhone`](#proving-a-number-from-the-account-changephone), which keeps both, or keep the number;
- `secondFactor.enroll`, `secondFactor.activate` and passkey registration
  while the user's number is set and unproved: prove it first, or remove it.

Without these, a number mistyped onto an account with a factor would let its
holder sign in by code and drop the factor on the way.

### Two channels on one account

On a type with an e-mail **and** a phone, each channel's first proof decides
what happens to the other, so a squatter keeps no way in:

| First proof of | The other channel | What happens |
| --- | --- | --- |
| the phone | absent, or unproved | the purge above runs; the e-mail (required wherever it is a channel) stays, unproved — on a [phone-first type](#a-phone-first-type-with-an-optional-e-mail) it is detached, its field being optional |
| the phone | **proved** | **refused with `PHONE_CHANGE_NEEDS_PROOF`**, and the account keeps everything — password, factor, sessions. The unproved number is detached from it when the schema lets the field go, so its holder can have an account of their own |
| the e-mail | unproved, or proved | the e-mail's first proof — a code, a link, a password reset, a verification — runs as always, and the same write removes the phone. On a [phone-first type](#a-phone-first-type-with-an-optional-e-mail) whose phone is proved, the phone anchors the account instead: nothing is purged and the number stays |

Only the first proofs that purge — a code, a link, a reset,
`verifyEmail.confirm(token, { firstProof: true })` — also end the sessions; a
plain `verifyEmail.confirm` removes the phone and leaves sessions as they are,
as it always has. On a type with both channels, verify with `firstProof: true`.

So a user whose e-mail is proved never loses their password or their sessions
to a phone code, and somebody who signed up with your number beside their own
e-mail cannot keep it: your first code detaches it. The other way, the e-mail
wins, because it is the password login and refusing its proof would lock its
holder out. **Beside an e-mail the phone field must be optional** — a required
one is a compile error — so a number can always be detached or removed. A type that signs numbers up is the exception: its phone is the anchor, and [its e-mail is the optional one](#a-phone-first-type-with-an-optional-e-mail).

The consequence: on an account whose e-mail is proved, the number is not
proved by signing in with it. A proof from the account, `changePhone`
(the phone's `changeEmail`), is [next on the roadmap](../roadmap.md#next).

### A second factor is still asked for

The code proves the phone, not the second factor. On a type that has one — a
user whose factor is active, whose phone was already verified — `confirm`
answers a challenge exactly as `signIn` does, and
[`secondFactor.confirm`](second-factor.md#confirming-the-code-at-sign-in)
redeems it. `confirm` then answers `SignInResult`, and reading `token` before
narrowing on `status` is a compile error; anywhere else it answers `SignedIn`
([the same rule as the e-mailed code](sign-in-code.md#a-second-factor-is-still-asked-for)).

```ts
// with janus({ secondFactor }) configured
const result = await clinic.patient.phoneCode.confirm(challenge, code);
switch (result.status) {
	case 'signedIn':
		// result.token, result.session: set the cookie
		break;
	case 'secondFactor':
		// result.challenge: a new challenge, for secondFactor.confirm
		break;
}
```

With [`janus({ devices })`](devices.md), `confirm` takes `{ device }` as its
third argument, as `signIn` does.

### What `confirm` refuses

| Rejects with | When | What to do |
| --- | --- | --- |
| `CODE_INVALID`, with `attemptsLeft` | the code does not match, or is not six digits | ask again while `attemptsLeft > 0`; at `0` the challenge is spent: request a new code |
| `TOKEN_UNKNOWN` | no such challenge — a typo, another user type's, **an e-mailed code's**, or a decoy's. It still costs an attempt | request a new code |
| `TOKEN_SPENT` | the challenge already signed someone in, its attempts ran out, or a newer `request` — on either channel — spent it | request a new code, and use the latest message |
| `TOKEN_EXPIRED` | `expiresAt` has passed | request a new code |
| `TOKEN_SPENT` after a move | `update` moved the user's number since the code was sent: it spends their sign-in codes, so moving back revives none | request a new code, to the current number |
| `TOKEN_STALE` | the number changed between the code's check and the sign-in (a write that raced it). The challenge is spent | request a new code, to the current number |
| `USER_INACTIVE` | the user was deactivated since the code was sent. The challenge is spent | answer 403 |
| `USER_INVALID` | a sign-up whose schema refuses `{ [field]: phone }` alone, see below | make the other fields optional |
| `STORE_FAILED` | the store did not answer | your 503, never a 401 |

Every refusal is a `TokenError` but `USER_INACTIVE` (`UserInactiveError`) and
`USER_INVALID` (`UserInvalidError`). The `TOKEN_STALE` message is
`phoneCode.confirm: the code was sent to a phone number the user no longer has`,
prefixed by the type when there are several.
[Troubleshooting](../troubleshooting.md#sign-in-codes-by-phone) has each
message with its cause.

## Signing up on the first code

With `phone: { field: 'phone', signUp: true }`, a number nobody holds is issued
a code too — `issued.user` is `null` — and **the first `confirm` creates the
user** from `{ [field]: phone }`, with the phone proved. That is the whole
sign-up: no password, no form beyond the number.

```ts
const issued = await auth.member.phoneCode.request('+237600000001');
if (issued !== null) {
	issued.user; // null: nobody holds the number yet
	await sendSms(issued.phone, `Your code is ${issued.code}.`);
}

const signedIn = await auth.member.phoneCode.confirm(challenge, code);
signedIn.user.phone; // '+237600000001'
signedIn.user.phoneVerified; // true
```

- **The schema must accept the number alone**: every other field optional. A
  schema that needs more — `name: z.string()` — is a compile-time refusal on
  `phone.signUp`, and at run time the `confirm` is `USER_INVALID`.
- **The event is `user.created` only.** The number was proved by the same
  code, so `user.phoneVerified` is not sent for a user it created.
- **If somebody created the user meanwhile** — through `create`, or another
  tab's code — `confirm` signs that holder in, proving their phone, and
  creates nobody.
- `issued.user` is `U | null` on such a type: read it after the `null` check,
  or not at all.
- Without `signUp`, `request` answers `null` for a number nobody holds, and the
  application creates users itself (`create`).

## The e-mail fallback

A type with **both** `phone` and an e-mail has `phoneCode` and the unchanged
`signInCode`, and a visitor can sign in by either:

```ts
const auth = janus({
	user: z.object({ email: z.email(), phone: z.string().optional() }),
	password: { login: 'email' },
	phone: 'phone',
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

await auth.phoneCode.request(phone); // an SMS
await auth.signInCode.request(email); // or an e-mail: spends the code sent by phone
```

Once a channel is proved, the other's first proof is settled by
[two channels on one account](#two-channels-on-one-account): the **first
proof of the e-mail removes the phone**, and the first proof of a phone on an
account whose e-mail is proved is refused. So the codes never leave both
proved on one account: a phone-first account signs in by phone until its
e-mail is first proved, and then by e-mail, its number gone. Their throttles count apart, and
their challenges are not interchangeable — see
[keeping the challenge](#keeping-the-challenge-with-the-visitor). An account
that proved its e-mail first gets a proved phone from
[`changePhone`](#proving-a-number-from-the-account-changephone).

## A phone-first type with an optional e-mail

On a type that signs numbers up (`phone: { field, signUp: true }`), the e-mail
is optional by construction: the number alone makes the account. Name the field
with `email` and the e-mail becomes a **second channel**, proved later:
`verifyEmail`, `changeEmail` and `signInCode` exist on the type, and the phone
stays its anchor.

```ts
const auth = janus({
	users: {
		member: {
			schema: z.object({
				phone: z.string(),
				email: z.email().optional(), // optional: nobody is asked for it at sign-up
				name: z.string().optional(),
			}),
			phone: { field: 'phone', signUp: true },
			email: 'email', // the opt-in: the e-mail is a channel of this type
		},
	},
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

// A member signed in by phone adds an e-mail from their account: the link goes
// to the new address, and following it proves it.
const sent = await auth.member.changeEmail.send(session.user, 'ada@example.test');
await auth.member.changeEmail.confirm(sent.token, { user: session.user });

// From then on the e-mail is the fallback channel:
const issued = await auth.member.signInCode.request('ada@example.test');
```

The opt-in is explicit, as `phone` is: a type with an optional field called
`email` and no `email: 'email'` has neither flow. `email` naming an **optional**
field is a compile error on a type that does not sign numbers up; there the
e-mail is a required field, as on any type.

The rules, with the phone as the anchor:

| What | Rule |
| --- | --- |
| `changeEmail` | gives a member with no e-mail a proved one, and moves a held one. The phone, the proof, the password, the factor and the sessions are untouched |
| `verifyEmail` | proves the e-mail the application set with `update` (`send` then `confirm`, or `proveFirst`). A member with no e-mail is `NOT_FOUND`, as `send` is anywhere |
| `signInCode.request(email)` | issues a code **only for a proved e-mail** on an account whose phone is proved: an e-mail the application set and nobody confirmed answers `null`, whoever holds the inbox, so it cannot take the account over. Prove it from the account first |
| The e-mail's first proof | on an account whose phone is proved, it stamps the proof and nothing else: no purge, no sessions ended, the number kept. With the phone unproved or absent, the rules of [two channels](#two-channels-on-one-account) apply |
| The phone's first proof | on an account whose e-mail is unproved, it detaches the e-mail (the field is optional), as it detaches an unproved number beside an e-mail. On an account whose e-mail is proved it is refused, as above |
| One live code | one code is live per user across both channels: asking by e-mail spends the one sent by phone, and the reverse |

`magicLink`, `stepUp` by e-mail and `findByEmail` come with the e-mail on any
type; a link or a code by e-mail follows the same rule as `signInCode`.

## Finding a user by number

`findByPhone(phone)` answers the user holding the number, or `null`, and spends
nothing. It is the lookup for an operator's script or an admin screen, where
`phoneCode.request` would answer only by issuing the holder a code — and
cancelling the one they had.

```ts
const user = await auth.member.findByPhone('+237 600 000 001'); // User | null
```

The number is normalised as `request` normalises it (separators stripped, a
leading `00` read as `+`), so any form of the number finds the same holder. A
value that is no number — not a string, or in no international form — is
nobody's: `null`, without asking the store, never a throw. An inactive user is
answered too, as `find` and `findByEmail` do. It counts nothing, issues nothing
and writes nothing: **an account-existence oracle**, so never expose it to an
anonymous client. It exists on every type with a `phone`.

## Options

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `phone` (on a user type) | `string \| PhoneConfig` | absent | Opts the type in: the field holding the number, and whether a number nobody holds signs up |
| `tokens.signInCode` | `Duration` | `'10m'` | How long a challenge — and so its code — can be confirmed. Shared with the e-mailed code |
| `mail.throttle` | `{ attempts, window }` \| `false` | `5` per `'10m'` | Requests per number per window, counted apart from the e-mailed flows; `false` counts nothing — limit the route yourself |

```ts
janus({
	users: { member: { schema: Member, phone: { field: 'mobile', signUp: true } } },
	store: createMemoryStores(),
	tokens: { signInCode: '5m' },
	mail: { throttle: { attempts: 3, window: '5m' } },
});
```

The code is always six digits and a challenge always takes five attempts;
neither is configurable.

## As routes

A fetch-style pair of handlers. The challenge travels in a cookie scoped to the
code route.

```ts
import { randomBytes } from 'node:crypto';
import { JanusError, MailThrottledError, TokenError, UserInvalidError } from '@softistx/janus';

const CHALLENGE = 'phone-code';
const scope = 'Path=/sign-in/phone; HttpOnly; Secure; SameSite=Strict';

export async function requestCode(request: Request): Promise<Response> {
	const { phone } = (await request.json()) as { phone: string };
	let issued;
	try {
		issued = await auth.member.phoneCode.request(phone);
	} catch (error) {
		if (error instanceof UserInvalidError) {
			return Response.json({ code: 'PHONE_INVALID' }, { status: 400 }); // not E.164: ask for the country
		}
		if (error instanceof MailThrottledError) {
			return Response.json(
				{ code: error.code, retryAfter: error.retryAfter },
				{ status: 429, headers: { 'retry-after': String(error.retryAfter) } },
			);
		}
		throw error;
	}
	if (issued !== null) {
		void sendSms(issued.phone, `${issued.code} is your sign-in code.`); // not awaited
	}
	// the same answer either way: a decoy challenge when nobody gets a code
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
		const signedIn = await auth.member.phoneCode.confirm(challenge, code);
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

`Max-Age=600` is the default ten minutes, written out so the decoy and the real
cookie are the same header. A wrong code leaves the cookie in place, so the
visitor types it again. These routes answer `attemptsLeft`, so the code route
tells a decoy from a real challenge; where that matters, use one answer for
every refusal. Rate-limit both routes per client before they reach `janus`.

## In a test

No SMS provider needed: `request` answers the code it would have sent.

```ts
import { expect, it } from 'bun:test';
import { z } from 'zod';
import { createMemoryStores, fixedClock, janus } from '@softistx/janus';

it('signs a number up with its first code, and not after ten minutes', async () => {
	const clock = fixedClock(Date.UTC(2026, 0, 1));
	const auth = janus({
		users: {
			member: { schema: z.object({ phone: z.string() }), phone: { field: 'phone', signUp: true } },
		},
		store: createMemoryStores(),
		clock,
	});

	const issued = await auth.member.phoneCode.request('+237 600 000 001');
	if (issued === null) throw new Error('expected a code');
	const signedIn = await auth.member.phoneCode.confirm(issued.challenge, issued.code);
	expect(signedIn.user.phoneVerified).toBe(true);

	const late = await auth.member.phoneCode.request('+237600000001');
	if (late === null) throw new Error('expected a code');
	clock.advance(10 * 60_000);
	await expect(auth.member.phoneCode.confirm(late.challenge, late.code)).rejects.toMatchObject({
		code: 'TOKEN_EXPIRED',
	});
});
```

## Signatures

```ts
interface PhoneCodeApi<U, Answer = SignedIn<U>, Holder = U> {
	readonly phoneCode: {
		request(phone: string): Promise<IssuedPhoneCode<Holder> | null>;
		prepare(phone: string): Promise<PreparedPhoneCode<Holder>>;
		confirm(challenge: string, code: string, options?: SignInOptions): Promise<Answer>;
	};
}

interface PreparedPhoneCode<Holder> {
	readonly challenge: string;                       // for the visitor, now: the one send() issues the code under
	send(): Promise<IssuedPhoneCode<Holder> | null>;  // once: a second call is a TypeError
}

interface PhoneProof {
	readonly phoneVerified: boolean; // on every user of a type with a phone
}

interface FindByPhoneApi<U> {
	findByPhone(phone: string): Promise<U | null>; // on every type with a phone
}
```

`Holder` is `U | null` on a type with `signUp: true`, and `U` elsewhere.
`Answer` is `SignInResult<U>` on a type with a password or an e-mail in an
instance given a `secondFactor`, and `SignedIn<U>` everywhere else.
`PhoneConfig`, `PhoneCodeApi`, `IssuedPhoneCode`, `PreparedPhoneCode`,
`PhoneProof`, `FindByPhoneApi` and `PhoneOf` are exported from `@softistx/janus`, as types;
`PhoneOf<Def>` is the phone field a type definition names, or `never`.

## See also

- [Signing in with an e-mailed code](sign-in-code.md) — the same flow on an e-mail address, and the fallback
- [The second factor](second-factor.md) — the challenge `confirm` answers for a user whose factor is active
- [E-mail flows](email-flows.md#requests-that-send-e-mail-are-throttled) — the throttle `request` counts with
- [Users](users.md) — `create` and `update`, and the logins a type holds
- [User events](events.md) — `user.phoneVerified`
- [Writing an adapter](adapters.md) — the store's `phoneProof`
- [Errors](errors.md) — every code and its status
- [Troubleshooting](../troubleshooting.md#sign-in-codes-by-phone) — by the message you see
