# The routes of an application

Every flow of `@softistx/janus` as a Hono route. What this package adds is small on
purpose — who the request belongs to, the cookie, the statuses — so each route
below is `janus()`'s own call with Hono around it.

## Wiring

```ts
import { janusErrors, session } from '@softistx/janus-hono';
import { Hono } from 'hono';
import { auth } from './auth';

export const app = new Hono();
app.onError(janusErrors());
```

`janusErrors()` is what turns a `JanusError` thrown anywhere — in a route, or
in `session()` — into its status. Without it, Hono answers 500 for all of
them. To log what the server must fix — every error answered 5xx, an outage
first — pass `report`; it runs before the answer:

```ts
app.onError(janusErrors({ report: (error) => logger.error(error) }));
```

To log every refusal too — why a sign-in failed, say — wrap it:

```ts
const answer = janusErrors();
app.onError((error, c) => {
	// `reason`, `login`, `slot`, `operation` and `cause` are here, never in the body
	logger.error(error);
	return answer(error, c);
});
```

`janusErrors({ fallback })` hands every other error to `fallback`; without one,
an `HTTPException` answers its own response and anything else is a logged
500, as Hono does by default.

A wrapper around `janusErrors()` takes the same options, `JanusErrorsOptions`,
with your defaults:

```ts
import { type JanusErrorsOptions, janusErrors } from '@softistx/janus-hono';

export const appErrors = (options: JanusErrorsOptions = {}) =>
	janusErrors({ report: (error) => logger.error(error), ...options });
```

### Binding the instances once

Every function of this package takes `auth` or `access` first.
`bindJanus()` binds them once — the same functions, the same types:

```ts
import { bindJanus } from '@softistx/janus-hono';

export const j = bindJanus({ auth, access });

app.use(j.session(), j.provide());
app.get('/me', j.session({ required: true }), (c) => c.json(c.var.user));
app.post('/sign-in', async (c) => {
	const user = j.sendSession(c, await auth.signIn(await c.req.json()));
	return c.json({ id: user.id });
});
```

A module of routes that receives `j` rather than importing it types it
`Bound<…>`, over the types of the instances it was given — only what is given
is bound, so `Bound<{ auth: typeof auth }>` has no `permission`:

```ts
import { type Bound, byParam } from '@softistx/janus-hono';

export type Janus = Bound<{ auth: typeof auth; access: typeof access }>;

export const recordRoutes = (j: Janus) =>
	new Hono()
		.use(j.session(), j.provide())
		.get('/records/:id', j.permission('view', 'record', byParam('id', (id) => records.find(id))), (c) =>
			c.json(c.var.object),
		);
```

`BoundSession`, `BoundAuth` and `BoundPermission` are its parts — `j.session`,
the three functions `auth` brings, and `j.permission` — for a helper that needs
only one of them.

The rest of this guide writes the unbound form; each call reads the same with
`j.` and without its first argument.

## Who the request belongs to

```ts
app.get('/', session(auth), (c) =>
	c.text(c.var.user === null ? 'Hello' : `Hello ${c.var.user.name}`),
);

app.get('/account', session(auth, { required: true }), (c) =>
	c.json(c.var.user), // typed: never null
);
```

`session()` reads the session token the way `auth.authenticate` does —
`Authorization: Bearer`, then `X-Session-Token`, then the cookie, **the first
present wins** — and sets `c.var.user` and `c.var.session`.

| The request presents | `c.var.user` | With `required: true` |
| --- | --- | --- |
| Nothing | `null` | 401, no body; the route never runs |
| A lapsed, revoked or unknown session | `null` | 401 |
| A session of an inactive user, or of another type than `type` | `null` | 401 |
| A live session | the user | the user |
| A session credential, while the store cannot answer | — `STORE_FAILED` is thrown | — 503 through `janusErrors()` |

### For a whole app

Hono types a chain, so `app.use(session(auth))` on its own line leaves the
routes after it untyped. Declare the app with the `Env` instead:

```ts
import { type SessionEnv, session } from '@softistx/janus-hono';

const app = new Hono<SessionEnv<typeof auth>>();
app.use(session(auth));
app.get('/', (c) => c.json({ signedIn: c.var.user !== null }));
```

An app whose every route requires a user of one type says so in both places,
and `c.var.user` is never `null` in it:

```ts
const rota = new Hono<SessionEnv<typeof auth, 'staff', true>>();
rota.use(session(auth, { type: 'staff', required: true }));
rota.get('/', (c) => c.json(rotaOf(c.var.user.username)));
```

### Renewal

Every session is renewed by `authenticate` in passing once `renewAfter` has
passed — `'1d'` by default, `false` for a fixed lifespan — and its expiry
moves. `session()` sends the cookie again after the route ran, with the
new `Expires` — to a request that presented the session as a cookie. A client
using `Authorization: Bearer` is renewed too, keeps its session token, and is never
handed a cookie. A route that sets the session cookie itself — `sendSession`
after a sign-in, `signOut` — keeps its own: the renewal is not sent over it.

## Sign-up and sign-in

```ts
import { sendSession } from '@softistx/janus-hono';

app.post('/sign-up', async (c) => {
	const { email, name, password } = await c.req.json(); // validate the shape yourself
	const user = sendSession(c, auth, await auth.signUp({ email, name, password }));
	return c.json({ id: user.id }, 201);
});

app.post('/sign-in', async (c) => {
	const { email, password } = await c.req.json();
	const user = sendSession(c, auth, await auth.signIn({ email, password }));
	return c.json({ id: user.id });
});
```

`sendSession` answers the user it signed in, so a cookie client's route never
holds the session token: it is in the `Set-Cookie`, and the body cannot leak
it.

**Password guessing is throttled per login by `@softistx/janus`**: past ten
passwords tried at one login in a 15-minute window, `signIn` refuses every
one, the right password included, until the window ends — nothing locks.
`janusErrors()` answers that refusal `401 { code: 'CREDENTIALS_INVALID',
retryAfter }` with a `Retry-After` header, the seconds until the next
window; the route needs no code of its own. `janus({ signIn: { throttle } })`
changes the limit ([passwords](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/passwords.md#password-guessing-is-throttled)).

**The requests that send an e-mail are throttled too.** Past five requests
for one address (or one user, for `verifyEmail.send`, `changeEmail.send` —
also counted per new address — and an e-mailed `stepUp.request`) in a
10-minute window, `@softistx/janus` throws `MAIL_THROTTLED` and sends nothing; `janusErrors()` answers it
`429 { code: 'MAIL_THROTTLED', retryAfter }` with a `Retry-After` header.
**A refused request spends and rotates nothing**: the last link or code sent
still works, so tell the visitor to use the last e-mail they received, or to
wait `retryAfter` seconds. `janus({ mail: { throttle } })` changes the limit;
keep its `window` no longer than the shortest `tokens.*` lifetime you use.
`@softistx/janus` never sees IP addresses, so add a per-IP ceiling in front of
these routes with `@softistx/redis` rate limits
([example](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/email-flows.md#requests-that-send-e-mail-are-throttled)).

What the throttle does not see is one password tried against many logins:
limit the route **per client address** as well, with the limiter you already
run, and a `changePassword` route per user — it compares the current
password too:

```ts
app.post('/sign-in', async (c) => {
	// The client address your trusted proxy sets — not a raw, spoofable X-Forwarded-For list.
	const client = clientAddress(c);
	if (!(await limiter.consume(`sign-in:${client}`))) {
		return c.body(null, 429, { 'retry-after': '900' });
	}
	const { email, password } = await c.req.json();
	const user = sendSession(c, auth, await auth.signIn({ email, password }));
	return c.json({ id: user.id });
});
```

With `secondFactor` configured, `signIn` may answer a challenge instead of a
session: narrow on `status` before `sendSession` — see
[A second factor](#a-second-factor).

To sign in with no password, by a code sent to the user's e-mail, see
[A code sent by e-mail](#a-code-sent-by-e-mail).

The refusals need no `try`: `janusErrors()` answers them.

| Thrown | Answered |
| --- | --- |
| `USER_INVALID` | 400 `{ code, issues }`, the fields that failed |
| `AVATAR_ID_INVALID` | 400 `{ code }` — an avatar id that is not a non-empty string of at most 512 characters that every store can keep |
| `PASSWORD_TOO_SHORT` | 400 `{ code, minLength }` |
| `LOGIN_TAKEN` | 409 `{ code }` |
| `CREDENTIALS_INVALID` | 401 `{ code }` — the same for an unknown login and a wrong password; `{ code, retryAfter }` and a `Retry-After` header once the login is throttled |
| `MAIL_THROTTLED` | 429 `{ code, retryAfter }` and a `Retry-After` header — a request that sends an e-mail, past its attempts in the window |
| `USER_INACTIVE` | 403 `{ code }` — only told to somebody who gave the right password |
| `EMAIL_UNVERIFIED` | 403 `{ code }` — the right password on an address a type with `password.requireVerifiedEmail` has not seen verified; only told to somebody who gave the right password |

A bearer client — a mobile app — keeps its session token itself and sends it
as `Authorization: Bearer`. Answer it the session token in the body, not a
cookie — keep what `signIn` answered:

```ts
const signedIn = await auth.signIn({ email, password });
return c.json({
	id: signedIn.user.id,
	token: signedIn.token,
	expiresAt: signedIn.session.expiresAt,
});
```

## A second factor

With `janus({ secondFactor })`, `signIn` answers either a session or a
**challenge** — `{ status: 'secondFactor', challenge, expiresAt, userId }` — and
`sendSession` only takes the first. **Narrow on `status` before
`sendSession`**: passing `signIn`'s answer straight in no longer compiles,
because a challenge has no `token` and no `session`.

```ts
import { sendSession } from '@softistx/janus-hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';

const CHALLENGE = 'sign-in-challenge';
const scope = { path: '/sign-in', httpOnly: true, secure: true, sameSite: 'Strict' } as const;

app.post('/sign-in', async (c) => {
	const { email, password } = await c.req.json();
	const result = await auth.signIn({ email, password });
	if (result.status === 'secondFactor') {
		// the challenge is a secret: a cookie for the code route only, never a URL or a log
		setCookie(c, CHALLENGE, result.challenge, { ...scope, expires: result.expiresAt });
		return c.json({ next: 'code' });
	}
	const user = sendSession(c, auth, result);
	return c.json({ id: user.id });
});

app.post('/sign-in/code', async (c) => {
	const { code } = await c.req.json();
	const challenge = getCookie(c, CHALLENGE);
	if (challenge === undefined) return c.json({ code: 'TOKEN_UNKNOWN' }, 400);
	const user = sendSession(c, auth, await auth.secondFactor.confirm(challenge, code));
	deleteCookie(c, CHALLENGE, scope);
	return c.json({ id: user.id });
});
```

With `janus({ passkeys })`, the challenge also says how it can be answered:
`result.methods` is `['totp']` or `['totp', 'passkey']`, and
`result.passkeyOptions` is present exactly when `methods` holds `'passkey'`.
Answer them to the page with the challenge (`c.json({ next: 'code', methods:
result.methods, passkeyOptions: result.passkeyOptions })`) and it picks; the
passkey answer goes to [`POST /sign-in` of `passkeyRoutes()`](#passkeys).
`passkeyOptions` names the user's credential ids: hand it only to a visitor
who just proved the first factor, which `signIn` checked.

A wrong code leaves the cookie in place, so the visitor types the next one.
`janusErrors()` answers what `confirm` throws:

| Thrown | Answered |
| --- | --- |
| `CODE_INVALID` | 401 `{ code, attemptsLeft }` — the attempts the challenge has left, `0` once the fifth wrong code spent it: sign in again. A spent user window adds `retryAfter` and a `Retry-After` header — wait, a new challenge does not help |
| `TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED` | 400 `{ code }` — send the visitor back to the password |
| `SECOND_FACTOR_NOT_ENROLLED` | 409 `{ code }` — the factor was disabled since `signIn`: sign in again |
| `USER_INACTIVE` | 403 `{ code }` |

`attemptsLeft` is the only thing the body adds: which cause of
`CODE_INVALID` it was — a wrong code or a reused one — is not told.

A user whose phone is gone answers the same challenge with a **recovery
code** instead, on a route of its own under the cookie's path:

```ts
app.post('/sign-in/recovery', async (c) => {
	const { code } = await c.req.json();
	const challenge = getCookie(c, CHALLENGE);
	if (challenge === undefined) return c.json({ code: 'TOKEN_UNKNOWN' }, 400);
	const recovered = await auth.secondFactor.recover(challenge, code);
	const user = sendSession(c, auth, recovered);
	deleteCookie(c, CHALLENGE, scope);
	return c.json({ id: user.id, recoveryCodesLeft: recovered.recoveryCodesLeft });
});
```

It shares the challenge's five attempts with `/sign-in/code`, and
`janusErrors()` answers it as above — plus `VERSION_CONFLICT`, 409, when the
same code signed in elsewhere at the same instant: sign in again.

A bearer client gets the challenge in the body instead, and sends it back
with the code:

```ts
app.post('/api/sign-in', async (c) => {
	const result = await auth.signIn(await c.req.json());
	if (result.status === 'secondFactor') {
		return c.json({ challenge: result.challenge, expiresAt: result.expiresAt });
	}
	return c.json({ token: result.token, expiresAt: result.session.expiresAt });
});
```

### Enrolling, activating, recovery codes, disabling

The user is signed in for these, so `session()` names them:

```ts
import { fresh, session } from '@softistx/janus-hono';

app.post('/account/second-factor', session(auth, { required: true }), async (c) => {
	const { secret, uri } = await auth.secondFactor.enroll(c.var.user);
	c.header('Cache-Control', 'no-store'); // the secret is shown once, and never cached
	return c.json({ secret, uri }); // the page renders uri as a QR code
});

app.post('/account/second-factor/activate', session(auth, { required: true }), async (c) => {
	const { code } = await c.req.json();
	const { recoveryCodes } = await auth.secondFactor.activate(c.var.user, code);
	c.header('Cache-Control', 'no-store'); // the recovery codes are shown once
	return c.json({ recoveryCodes });
});

app.post('/account/second-factor/recovery-codes', session(auth, { required: true }), async (c) => {
	const { code } = await c.req.json(); // a fresh code from the app
	const { recoveryCodes } = await auth.secondFactor.regenerateRecoveryCodes(c.var.user, code);
	c.header('Cache-Control', 'no-store');
	return c.json({ recoveryCodes });
});

// Your policy: a proof in the last five minutes — a sign-in or a step-up.
app.delete('/account/second-factor', session(auth, { required: true }), fresh('5m'), async (c) => {
	await auth.secondFactor.disable(c.var.user);
	return c.body(null, 204);
});
```

| Thrown | Answered |
| --- | --- |
| `SECOND_FACTOR_ACTIVE` | 409 `{ code }` — `enroll` or `activate` on a factor already active |
| `EMAIL_UNVERIFIED` | 403 `{ code }` — `enroll` or `activate` while the account's e-mail is not proved |
| `SECOND_FACTOR_NOT_ENROLLED` | 409 `{ code }` — `activate` before `enroll`, or `regenerateRecoveryCodes` without an active factor |
| `CODE_INVALID` | 401 `{ code }` from `activate`, which counts no attempts; 401 `{ code, attemptsLeft, retryAfter? }` from `regenerateRecoveryCodes` (and `stepUp.confirm` with an app's code), `retryAfter` once the user's window is spent |

**The regenerate route needs no limiter of its own.** `regenerateRecoveryCodes`
counts five attempts per user per 15-minute window in the store, so a stolen
session cannot guess the app's code there one request at a time: past the
fifth, it answers `401 {"code":"CODE_INVALID","attemptsLeft":0,"retryAfter":600}`
with a `Retry-After: 600` header, the right code included, until the window
frees. Two client reactions: with `retryAfter`, tell the user to wait that
many seconds (a new step-up challenge does not help); with `attemptsLeft: 0`
and no `retryAfter`, the challenge's own tries are spent — request a new one. A limiter in front of it — per IP, per
user — is still yours to add for load, never needed for the guesses.

The key rotation, the attempts and the replay rules are
[`@softistx/janus`'s second factor guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/second-factor.md).

## A code sent by e-mail

A sign-in by e-mailed code is two routes, built like
[the second factor's](#a-second-factor): the first asks for a code and keeps
the **challenge** in a cookie scoped to the second, which takes the code and
opens the session. Sending the e-mail is yours.

```ts
import { sendSession } from '@softistx/janus-hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';

const CODE_CHALLENGE = 'sign-in-code';
const codeScope = { path: '/sign-in/email', httpOnly: true, secure: true, sameSite: 'Strict' } as const;

/** Runs `work` off the request, and reports what it throws: nobody else will see it. */
const offRequest = (work: () => Promise<unknown>): void => void work().catch(reportError);

app.post('/sign-in/email', async (c) => {
	const { email } = await c.req.json();
	// counted, nobody looked up, a challenge minted: MAIL_THROTTLED → 429 by janusErrors()
	const pending = await auth.signInCode.prepare(email);
	offRequest(async () => {
		const issued = await pending.send(); // the lookup and the code, off the visitor's request
		if (issued !== null) await mailer.send(issued.email, `Your sign-in code: ${issued.code}`); // the code only
	});
	// the same answer either way: a challenge for everybody, TOKEN_UNKNOWN when nobody holds the e-mail
	setCookie(c, CODE_CHALLENGE, pending.challenge, { ...codeScope, maxAge: 600 });
	return c.json({ next: 'code' }, 202);
});

app.post('/sign-in/email/code', async (c) => {
	const { code } = await c.req.json();
	const challenge = getCookie(c, CODE_CHALLENGE);
	if (challenge === undefined) return c.json({ code: 'TOKEN_UNKNOWN' }, 400);
	const user = sendSession(c, auth, await auth.signInCode.confirm(challenge, code));
	deleteCookie(c, CODE_CHALLENGE, codeScope);
	return c.json({ id: user.id });
});
```

**The request route answers the same whoever asked** — the same status, the
same body, and a cookie either way, in the same time. `signInCode.prepare`
(`@softistx/janus` 0.20) counts the address and mints the challenge **without
looking anybody up**, so it makes the same store calls for any address;
`send()`, which looks the address up and issues the code under that
challenge, runs after the answer. For an address nobody holds `send()`
answers `null`, and the challenge confirms as `TOKEN_UNKNOWN`. `maxAge: 600`
is the default ten minutes of `tokens.signInCode`. `@softistx/janus` throttles
each address — five requests per 10 minutes, then `MAIL_THROTTLED` from
`prepare`, in the visitor's request, which `janusErrors()` answers 429 with
`Retry-After` (the last code sent still works — every live one under
`signInCode: { live: 'all' }`); rate-limit the route per
client yourself, since one client can ask for many addresses. `send()` runs
once: a second call is a `TypeError`, so a retry prepares again. With
`signInCode.request(email)` instead, the route would wait for the lookup —
its time would tell — and would set a random decoy challenge for `null`.

The code route still tells a decoy apart: a wrong code against it is 400
`TOKEN_UNKNOWN`, against a real challenge 401 `CODE_INVALID` with
`attemptsLeft`. Where your users' addresses must stay secret, answer every
refusal of that route alike, before `janusErrors()` sees it:

```ts
import { JanusError } from '@softistx/janus';

app.onError((error, c) =>
	error instanceof JanusError && error.code !== 'STORE_FAILED' && c.req.path === '/sign-in/email/code'
		? c.json({ code: 'CODE_INVALID' }, 401) // no attemptsLeft: it would tell a real challenge from a decoy
		: answer(error, c),
);
```

with `answer` the `janusErrors()` of [Wiring](#wiring).

The code goes in the e-mail, **the challenge never does**: not in the
e-mail, not in a link, not in a log.

A wrong code leaves the cookie in place, so the visitor types it again.
`janusErrors()` answers what `confirm` throws, with the statuses above:

| Thrown | Answered |
| --- | --- |
| `CODE_INVALID` | 401 `{ code, attemptsLeft }` — the attempts the challenge has left, `0` once the fifth wrong code spent it |
| `TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED` | 400 `{ code }` — offer to send a new code |
| `TOKEN_STALE` | 400 `{ code }` — the user's address is not the one the code was sent to (written outside janus, or moved while a code was being requested): send a new one |
| `USER_INACTIVE` | 403 `{ code }` |

`confirm` marks the user's e-mail verified: the code reached the inbox.

### With a second factor

With `janus({ secondFactor })`, a user whose factor is active gets a
**challenge** from `signInCode.confirm`, not a session — the code proves the
e-mail, not the factor — and passing its answer straight to `sendSession`
no longer compiles on a type with a password. Narrow on `status`, and hand
the challenge to the second factor's cookie, so
[`/sign-in/code`](#a-second-factor) takes it from there:

```ts
app.post('/sign-in/email/code', async (c) => {
	const { code } = await c.req.json();
	const challenge = getCookie(c, CODE_CHALLENGE);
	if (challenge === undefined) return c.json({ code: 'TOKEN_UNKNOWN' }, 400);
	const result = await auth.signInCode.confirm(challenge, code);
	deleteCookie(c, CODE_CHALLENGE, codeScope);
	if (result.status === 'secondFactor') {
		setCookie(c, CHALLENGE, result.challenge, { ...scope, expires: result.expiresAt });
		return c.json({ next: 'secondFactor' });
	}
	const user = sendSession(c, auth, result);
	return c.json({ id: user.id });
});
```

A user type with no password has no second factor, so its `confirm` always
answers a session. The attempts, the lifetime and every refusal are
[`@softistx/janus`'s sign-in code guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/sign-in-code.md).

## A link sent by e-mail

A sign-in by e-mailed link takes three routes. The first asks for a link.
The link then opens **a page that spends nothing**, and that page's button
posts the token back to the third route, which signs the user in.

`offRequest` is the helper of [a code sent by e-mail](#a-code-sent-by-e-mail).

Never sign in on the link's `GET`. Mail scanners open every link in an
e-mail and would spend the token before the user clicks. Sending the e-mail
is your job.

```ts
import { JanusError, TokenError } from '@softistx/janus';
import { sendSession } from '@softistx/janus-hono';
import { csrf } from 'hono/csrf';

const ORIGIN = 'https://app.example';
const TOKEN = /^[A-Za-z0-9_-]{43}$/; // 32 bytes, base64url: the only thing echoed into the page

app.post('/sign-in/email/link', async (c) => {
	const { email } = await c.req.json();
	const pending = await auth.magicLink.prepare(email); // counted, nobody looked up: MAIL_THROTTLED → 429
	offRequest(async () => { // offRequest: see A code sent by e-mail (#a-code-sent-by-e-mail)
		// the lookup and the token, after the answer, so its time tells nothing; in production, a queue
		const issued = await pending.send();
		if (issued !== null) await mailer.send(issued.email, `${ORIGIN}/sign-in/link?token=${issued.token}`);
	});
	return c.body(null, 202); // the same answer either way: nothing of a link reaches the visitor
});

// GET: what the e-mail links to. It renders a page and does nothing else.
app.get('/sign-in/link', (c) => {
	const token = c.req.query('token') ?? '';
	c.header('Referrer-Policy', 'strict-origin'); // the origin only: never the token
	c.header('Cache-Control', 'no-store');
	if (!TOKEN.test(token)) return c.text('This link is not valid.', 400);
	return c.html(`<!doctype html><meta charset="utf-8"><title>Sign in</title>
<form method="post" action="/sign-in/link">
	<input type="hidden" name="token" value="${token}">
	<button>Sign in</button>
</form>`);
});

// POST: the page's button. csrf() answers 403 to a form posted from another site.
app.post('/sign-in/link', csrf({ origin: ORIGIN }), async (c) => {
	const token = String((await c.req.parseBody()).token ?? '');
	try {
		sendSession(c, auth, await auth.magicLink.confirm(token));
		return c.redirect('/', 303);
	} catch (error) {
		if (error instanceof TokenError || (error instanceof JanusError && error.code === 'VERSION_CONFLICT')) {
			return c.redirect('/sign-in?link=expired', 303); // ask for another link
		}
		throw error; // USER_INACTIVE 403, STORE_FAILED 503: janusErrors()
	}
});
```

- **The request route answers `202` whoever asked.** `magicLink.request`
  answers `null` for an address nobody holds and for an inactive user. With
  a code, the route needs a decoy challenge. Nothing of a link reaches the
  visitor, so here there is no decoy to forge. Every call sends an e-mail
  and, unless `magicLink.live` is `'all'`, cancels the link sent before it:
  `@softistx/janus` throttles each address
  (`MAIL_THROTTLED`, 429 with `Retry-After`), and per client stays yours.
- **The page echoes only a token of the token's shape.** Anything else
  written into the HTML is a cross-site scripting hole. Use a button, not a
  script that submits the form by itself: a scanner that runs scripts would
  submit it too.
- **Put `csrf({ origin })` on the `POST`.** The token does not identify the
  browser that asked for it. Without the check, any site could post a token
  for an account it controls and sign its visitor into that account.
- **Send the page with `Referrer-Policy: strict-origin`.** A `Referer` then
  holds the origin only — never the path and the token in its query — so
  nothing the page loads learns the token. Not `no-referrer`: with it the
  browser posts the form with `Origin: null`, and wherever `csrf()` falls
  back to the `Origin` — no `Sec-Fetch-Site` on plain HTTP off `localhost`,
  or from an older browser — the button's own `POST` answers
  [403](../troubleshooting.md#403-forbidden-on-post-sign-inlink).
- **Answer the `POST` with a `303`**, so that reloading the page does not
  post the spent token again. The cookie that `sendSession` set is sent with
  the redirect.

`confirm` spends the link on its first call, whether that call signs the
user in or is refused, and it marks the user's e-mail verified. To the user,
every `TOKEN_*` error means the same thing: ask for another link. The rare
`VERSION_CONFLICT` means the same too; it happens when the user record was
written while the e-mail was being proved.

### With a second factor

With `janus({ secondFactor })`, a user whose factor is active gets a
**challenge** from `magicLink.confirm`, not a session. On a type with a
password, passing that answer straight to `sendSession` no longer compiles.
Narrow on `status`, and hand the challenge to the second factor's cookie:

```ts
app.post('/sign-in/link', csrf({ origin: ORIGIN }), async (c) => {
	const token = String((await c.req.parseBody()).token ?? '');
	const result = await auth.magicLink.confirm(token);
	if (result.status === 'secondFactor') {
		setCookie(c, CHALLENGE, result.challenge, { ...scope, expires: result.expiresAt });
		return c.redirect('/sign-in/second-factor', 303); // a page of yours whose form posts the app's code to /sign-in/code
	}
	sendSession(c, auth, result);
	return c.redirect('/', 303);
});
```

[`@softistx/janus-mail`](https://github.com/softistx/janus/tree/develop/packages/janus-mail) sends
this e-mail with `mail.magicLink(issued)`, building its button with
`links.magicLink(token)`. Point `links.magicLink` at the `GET` route above.
For the lifetime and every refusal, see [`@softistx/janus`'s sign-in link
guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/magic-link.md).

## Accepting an invitation

An invitation is the application's own proof: it issued the token, and the
person followed it. `auth.signInProven(userId)` signs them in on that proof
— no e-mail, no mail-throttle count, no link spent — and answers what
`signIn` answers, so `sendSession` and the second factor work as above.
There is no route of this package for it: the proof is yours to check, and
the id must come from your invitation's record, **never from the request**.

```ts
app.post('/invitation/accept', csrf({ origin: ORIGIN }), async (c) => {
	const token = String((await c.req.parseBody()).token ?? '');
	const invitation = await invitations.spend(hash(token), new Date()); // yours: once, unexpired
	if (invitation === null) return c.json({ code: 'INVITATION_INVALID' }, 404);

	// The invitation reached the inbox: prove it first — on an address never proved, this
	// drops a password, a second factor and sessions somebody else set on it.
	const user = await auth.get(invitation.userId);
	if (user.email !== invitation.email) return c.json({ code: 'INVITATION_INVALID' }, 404);
	await auth.verifyEmail.proveFirst(user);
	// Then sign in — last, since proveFirst revokes every session.
	const result = await auth.signInProven(user, { device: deviceOf(c) });
	if (result.status === 'secondFactor') {
		setCookie(c, CHALLENGE, result.challenge, { ...scope, expires: result.expiresAt });
		return c.redirect('/sign-in/second-factor', 303);
	}
	sendSession(c, auth, result);
	return c.redirect('/', 303);
});
```

`verifyEmail.proveFirst` (`@softistx/janus` 0.22) comes first, and before any
`setPassword` your form makes: it drops the password and revokes every
session. The check on `email` keeps it from proving an address the user
changed since the invitation was sent.

Not `magicLink.request` then `confirm` at once: `request` counts against
the mail throttle per address, so five anonymous requests for the invitee's
address would answer this route 429. See [`@softistx/janus`'s
sessions guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/sessions.md#signing-in-on-your-own-proof--signinproven).

## The device cookie

With `janus({ devices })`, every sign-in can tell the user it came from a
device they had not signed in from. The browser keeps a **device token** in
a long-lived cookie of its own; `deviceOf(c)` reads it for the sign-in's
`device`, and `sendSession` sets it from the answer's `deviceToken` — the
first time, and again at every sign-in, so it lasts another 400 days:

```ts
import { deviceOf, sendSession } from '@softistx/janus-hono';

app.post('/sign-up', async (c) => {
	const { email, name, password } = await c.req.json();
	const signedUp = await auth.signUp({ email, name, password }, { device: deviceOf(c) });
	return c.json({ id: sendSession(c, auth, signedUp).id }, 201); // the device is known from the start
});

app.post('/sign-in', async (c) => {
	const { email, password } = await c.req.json();
	const signedIn = await auth.signIn({ email, password }, { device: deviceOf(c) });
	const user = sendSession(c, auth, signedIn);
	return c.json({ id: user.id, newDevice: signedIn.newDevice });
});
```

`deviceOf(c)` answers `null` for a browser with no device cookie, or an
empty one: the sign-in then mints its first token. A token that proves
nothing — another user's, a forged one, one whose key was removed — is a
new device, never an error. A sign-in given no `device` answers no
`deviceToken`, and `sendSession` sets no device cookie.

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `name` | `string` | `'janus-device'` (`DEVICE_COOKIE`) | The cookie's name |
| `domain` | `string` | none | `Domain=` |
| `path` | `string` | `'/'` | `Path=`: keep it covering every sign-in route |
| `sameSite` | `'Lax' \| 'Strict' \| 'None'` | `'Lax'` | `SameSite=` — Hono's capitalised values, unlike `janus({ cookie })`'s `'lax'` |
| `secure` | `boolean` | `true` | `Secure` |
| `maxAge` | seconds | `34560000`, 400 days | `Max-Age=` — the longest a browser keeps a cookie; above `34560000`, or negative, or not finite, `sendSession` throws a `RangeError` |

The cookie is always `HttpOnly`. Give `deviceOf` and `sendSession` the same
options — one object, passed to both:

```ts
import { type DeviceCookieOptions, bindJanus, deviceOf } from '@softistx/janus-hono';

const device: DeviceCookieOptions = { name: 'device', sameSite: 'Strict' };
const j = bindJanus({ auth });

app.post('/sign-in', async (c) => {
	const signedIn = await auth.signIn(await c.req.json(), { device: deviceOf(c, device) });
	j.sendSession(c, signedIn, { device });
	return c.body(null, 204);
});
```

**With a second factor, give the device again.** The challenge `signIn`
answers carries no device, and sets no device cookie: `confirm` and
`recover` decide, from what they are given. The device cookie's path is
`/`, so the code routes read it too:

```ts
app.post('/sign-in/code', async (c) => {
	const { code } = await c.req.json();
	const challenge = getCookie(c, CHALLENGE);
	if (challenge === undefined) return c.json({ code: 'TOKEN_UNKNOWN' }, 400);
	const signedIn = await auth.secondFactor.confirm(challenge, code, { device: deviceOf(c) });
	const user = sendSession(c, auth, signedIn); // and the device cookie
	deleteCookie(c, CHALLENGE, scope);
	return c.json({ id: user.id });
});
```

The same holds for `/sign-in/recovery`, `signInCode.confirm` and
`magicLink.confirm`: pass `{ device: deviceOf(c) }` to each.

**A sign-out leaves the device cookie**: `signOut` clears the session
cookie only, so the device stays known. A browser two people take turns
signing in on holds one user's token at a time, so each of them is told of
a new device at every turn.

A bearer client — a mobile app — has no cookie jar to share: answer it the
`deviceToken` in the body, and take it back as `device`:

```ts
app.post('/api/sign-in', async (c) => {
	const { email, password, deviceToken } = await c.req.json();
	const signedIn = await auth.signIn({ email, password }, { device: deviceToken ?? null });
	return c.json({ token: signedIn.token, deviceToken: signedIn.deviceToken });
});
```

The notice itself — which device, when — is
[`@softistx/janus-mail`](https://github.com/softistx/janus/tree/develop/packages/janus-mail)'s
`newSignIn`, sent when `signedIn.newDevice` is `true`, and everything about
the token is in [`@softistx/janus`'s devices guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/devices.md).

## A step-up

A route a stolen session should not run alone — deleting the account,
changing the e-mail, disabling the second factor — asks for a **recent
proof** with `fresh(maxAge)`, after `session()`:

```ts
import { fresh, session } from '@softistx/janus-hono';

app.delete('/account', session(auth, { required: true }), fresh('10m'), async (c) => {
	await auth.delete(c.var.user);
	return c.body(null, 204);
});
```

A session that signed in, or was confirmed by a step-up, less than ten
minutes ago runs the route. An older one is answered
`403 {"code":"STEP_UP_REQUIRED"}` by `janusErrors()` — not a denial: the
client runs a step-up, then sends the same request again. Two routes, built
like [the code sent by e-mail](#a-code-sent-by-e-mail), except that both
need the session:

```ts
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';

app
	.post('/step-up', session(auth, { required: true }), async (c) => {
		const issued = await auth.stepUp.request(c.var.user);
		if (issued.via === 'email') {
			await mailer.send(issued.email, `Your confirmation code: ${issued.code}`); // yours
		}
		setCookie(c, 'step-up-challenge', issued.challenge, {
			path: '/step-up', httpOnly: true, secure: true, sameSite: 'Strict', expires: issued.expiresAt,
		});
		return c.json({ via: issued.via }); // 'secondFactor': the code comes from their app
	})
	.post('/step-up/code', session(auth, { required: true }), async (c) => {
		const { code } = await c.req.json();
		const challenge = getCookie(c, 'step-up-challenge') ?? '';
		await auth.stepUp.confirm(c.req.raw, challenge, code);
		deleteCookie(c, 'step-up-challenge', { path: '/step-up' });
		return c.body(null, 204);
	});
```

- **`confirm` takes the request**: it stamps the session that request
  presents — `c.req.raw`, with its cookie or its `Authorization` header —
  and opens none, so there is no cookie to send again. A challenge carried
  to another session is `TOKEN_UNKNOWN`, 400.
- **`via: 'secondFactor'`** — a user whose second factor is active confirms
  with their app's code, and no e-mail is sent. A step-up is never weaker
  than the sign-in the account asks for.
- **A wrong code** is `401 {"code":"CODE_INVALID","attemptsLeft":n}`, as on
  the sign-in code form; the fifth spends the challenge.

`fresh()` reads `session.authenticatedAt` and nothing else: no store read.
In a spec, pass `janus()`'s clock — `fresh('10m', { clock })` — so
`clock.advance()` ages the session. Every refusal is in
[`@softistx/janus`'s step-up guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/step-up.md).

## Sign-out

```ts
import { signOut } from '@softistx/janus-hono';

app.post('/sign-out', async (c) => {
	await signOut(c, auth);
	return c.body(null, 204);
});

app.post('/sign-out-everywhere', session(auth, { required: true }), async (c) => {
	await auth.signOutEverywhere(c.var.user, { except: c.var.session.id });
	return c.body(null, 204);
});
```

`signOut` clears the cookie whatever it revoked, so a browser holding a stale
cookie drops it too.

## E-mail verification and password reset

Sending the e-mail is yours; the one-time token goes in a link. `offRequest`
is the helper of [a code sent by e-mail](#a-code-sent-by-e-mail).

```ts
app.post('/verify-email', session(auth, { required: true }), async (c) => {
	const { token, email } = await auth.verifyEmail.send(c.var.user);
	await mailer.send(email, `https://app.test/verify?token=${token}`);
	return c.body(null, 202);
});

app.post('/verify-email/confirm', async (c) => {
	const { token } = await c.req.json();
	await auth.verifyEmail.confirm(token, { firstProof: true }); // TOKEN_* → 400; VERSION_CONFLICT → 409 (send a new link); firstProof also drops the password of a user who signed up and has not verified yet
	return c.body(null, 204);
});

app.post('/reset-password', async (c) => {
	const { email } = await c.req.json();
	const pending = await auth.resetPassword.prepare(email); // counted, nobody looked up: MAIL_THROTTLED → 429
	offRequest(async () => { // offRequest: see A code sent by e-mail (#a-code-sent-by-e-mail)
		const issued = await pending.send(); // the lookup and the link, off the visitor's request
		if (issued !== null) await mailer.send(issued.email, `https://app.test/reset?token=${issued.token}`);
	});
	return c.body(null, 202); // the same answer, in the same time, either way: never say which e-mails exist
});

app.post('/reset-password/confirm', async (c) => {
	const { token, password } = await c.req.json();
	await auth.resetPassword.confirm(token, password); // signs the user out everywhere
	return c.body(null, 204);
});
```

## API keys

A script, a CI job or a partner calls your API without a browser: it presents
an API key (`Authorization: Bearer sl_…`, made by `auth.apiKeys.create`, see
[`@softistx/janus` — API keys](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/api-keys.md))
and acts as its user. **Keys are opt-in per route group**: only a
`session(auth, { apiKey: true })` accepts one. Everywhere else a key-shaped
bearer is anonymous, and a key is accepted only from `Authorization: Bearer`:
in the session cookie or `X-Session-Token` it is anonymous on these routes too. The instance needs `janus({ apiKeys })`; without it the
first request is a `TypeError`.

```ts
import { type PrincipalEnv, session } from '@softistx/janus-hono';

const api = new Hono<PrincipalEnv<typeof auth>>();
api.use(session(auth, { apiKey: true, required: true }));
api.get('/reports', (c) => {
	// c.var.user: whoever the key (or the session) belongs to
	// c.var.principal.via: 'session' | 'apiKey'
	// c.var.apiKey: the key, or null for a session
	return c.json(reportsOf(c.var.user.id));
});
```

| `c.var` | A session | An API key |
| --- | --- | --- |
| `user` | the user | the key's user |
| `principal` | `{ via: 'session', … }` | `{ via: 'apiKey', apiKey, … }` |
| `apiKey` | `null` | the key (never its secret) |
| `session` | the session | `null` |

Existing routes are unchanged: without the option `c.var.principal` and
`c.var.apiKey` are not set and `c.var.session` means what it always did. On
an `apiKey: true` route, read `c.var.principal.via` before `c.var.session`.
A key is not renewed, so no cookie is sent for it.

### A key is never fresh

`fresh()` behind such a route throws `STEP_UP_REQUIRED` with
`reason: 'apiKey'` for a key: `403 {"code":"STEP_UP_REQUIRED"}`. A step-up
cannot make a key fresh, so a sensitive route (creating keys, deleting the
account) stays a signed-in session's: keep it behind `session(auth)` without
`apiKey`, or let the client fall back to a session.

### A rate limit per key

Key the limiter on `principal.apiKey.id`, not on the user or the IP: a user
with several keys limits each separately, and a leaked key is throttled
without locking its owner out.

```ts
import { type PrincipalEnv, session, type UserOfAuth } from '@softistx/janus-hono';
import { createMiddleware } from 'hono/factory';

// `limiter.hit(key)` is yours (for example @softistx/redis's rate limit):
// it answers whether the key may go on.
const perKey = createMiddleware<PrincipalEnv<typeof auth, UserOfAuth<typeof auth>['type'], true>>(
	async (c, next) => {
		const { principal } = c.var;
		if (principal.via === 'apiKey' && !(await limiter.hit(principal.apiKey.id))) {
			return c.body(null, 429, { 'Retry-After': '60' });
		}
		await next();
		return undefined;
	},
);

api.use(session(auth, { apiKey: true, required: true }), perKey);
```

Sessions pass through untouched; give them their own limit if you want one.

### Errors

Creating a key can refuse with `API_KEY_LIMIT` (409,
`{ "code": "API_KEY_LIMIT", "maxActive": 10 }`) and `API_KEY_INVALID` (400,
`{ "code": "API_KEY_INVALID", "field": "name" }`, `field` being `name` or
`lifetime`). `janusErrors()` and `bodyOf` carry `maxActive` and `field`. A route
calling `updateOwned` or `rotateOwned` can answer `409 {"code":"API_KEY_NOT_STANDING"}`
for a service key that is revoked, lapsed or already replaced.

## Social sign-in

`socialRoutes(auth, options)` is a Hono sub-app with the routes of
[`@softistx/janus`'s social sign-in](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md):

| Route | What it does |
| --- | --- |
| `GET /:provider?returnTo=/path` | `auth.social.start`: appends the flow cookie, 302 to the provider. A bad `returnTo` is `RETURN_TO_INVALID` (400), an unknown provider `SOCIAL_PROVIDER_UNKNOWN` (404), an unreachable one `PROVIDER_ERROR` (502) |
| `GET /:provider/callback` | `auth.social.complete`: see below. Its success answers (the session cookie, or `onSecondFactor` with a challenge) carry `Cache-Control: no-store`, as the start and the link redirects do (they set the flow cookie) |
| `POST /:provider/link?returnTo=/path` | Behind `session({ required: true })` and `fresh()`: `auth.social.link`, 303 to the provider. Anonymous 401, a stale session `STEP_UP_REQUIRED` |
| `DELETE /links/:provider/:accountId` | Behind the same: `auth.social.unlink`. 204, 404 for a link that is not the user's, `LAST_SIGN_IN_METHOD` (409) for their last way in |

```ts
import { bindJanus } from '@softistx/janus-hono';

const j = bindJanus({ auth });
app.route(
	'/auth/social',
	j.socialRoutes({
		type: 'patient', // only when several user types configure social
		defaultReturnTo: '/dashboard',
		onSecondFactor: (c, result) => {
			setCookie(c, 'sf', result.challenge, { httpOnly: true, sameSite: 'Lax', maxAge: 300 });
			return c.redirect('/two-factor');
		},
	}),
);
```

### The callback

1. It reads the flow from the cookie named `auth.social.cookie.name` and calls
   `complete` (with the device cookie as the sign-in's `device` when you gave
   `device`, and the signed-in user as `current`, which a link flow needs).
2. **Signed in**: the session cookie (and the device cookie) are appended with
   `sendSession`, then 302 to the flow's `returnTo`, or `defaultReturnTo`
   (`/` by default). **Linked** (a link flow): 302 likewise, no session.
   **Second factor**: your `onSecondFactor(c, result)` answers.
3. **Refused** with one of the visitor's refusals (the ten social codes,
   `USER_INACTIVE`, `EMAIL_UNVERIFIED`, `STEP_UP_REQUIRED`): 302 to the same path with
   `?socialError=<code>` added before any fragment, or your
   `onRefusal(c, error, location)`, which gets that location. Any other
   error is thrown to `app.onError`: `STORE_FAILED` is a 503 with
   `janusErrors()`, a bug is Hono's 500.

**The flow cookie** is cleared on every outcome except one: an error whose
`flowSpent === false` (the cookie missing, or a `state` that is not the
flow's) keeps it, because a forged callback must not burn the visitor's real
flow, which may still arrive. A refused `FLOW_MISMATCH` carries no `returnTo`,
so it lands on `defaultReturnTo`.

**`returnTo` is never taken from the request.** It comes from the error's or
the result's `returnTo`, which the core fills from the flow it checked and
bound; the route does not unpack the cookie. It is checked once more with the
core's `isReturnTo` (a path of your site; see the social guide) and replaced by `defaultReturnTo` if it fails.

### Options

| Option | Default | Effect |
| --- | --- | --- |
| `onSecondFactor(c, result)` | required | Answers when the user has a second factor; `result.challenge` goes to `secondFactor.confirm` |
| `onRefusal(c, error, location)` | 302 to `location` | Answers a refusal. Do not put `error.message` or `error.cause` in a response |
| `defaultReturnTo` | `'/'` | Where the visitor lands without a valid `returnTo`; a path of your site, else a `TypeError` |
| `type` | none | The user type, when several configure `social` |
| `session` | `session(auth, { required: true, type })` | Another middleware for the link and unlink routes; it must answer 401 to an anonymous request |
| `device` | none | `DeviceCookieOptions`: pass it when `janus({ devices })` is wired, so the callback reads and sets the device cookie like [the sign-in routes](#the-device-cookie). Without `devices` in `janus()`, leave it out |
| `freshWithin` | `'10m'` | The `fresh()` window; set it to the core's `social.freshWithin` |
| `clock` | the system's | The clock given to `janus()`, in a spec |

The routes ask for no CSRF token: the flow cookie is `SameSite=Lax` and the
callback is a `GET` the provider redirects to. `POST` and `DELETE` are
the application's to protect (Hono's `csrf()`), as for any cookie-authenticated
route.

**Rate-limit the start route.** `GET /:provider` is anonymous and writes a token
per request, so anyone can fill the token store. Put a rate limit in front of
it, for example with `@softistx/redis`.

## Passkeys

`passkeyRoutes(auth, options?)` is the one set of routes this package mounts
for you besides the social ones: the bodies are the browser's WebAuthn JSON,
which an application has no reason to reshape. It needs `janus({ secondFactor,
passkeys })` (a passkey stands beside an active TOTP) and a verifier; the
core's [passkeys guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/passkeys.md)
has the wiring.

```ts
import { janusErrors, passkeyRoutes } from '@softistx/janus-hono';

app.route('/auth/passkeys', passkeyRoutes(auth, { device: {} })); // device: only with janus({ devices })
app.onError(janusErrors());
```

With several user types, name the one that holds passkeys: `janus()` puts
`passkeys`, `secondFactor` and `stepUp` under `auth.<type>`, and the routes call
those (the session and the cookie come from `auth`). Mount one set per type;
a session of another type is answered 401:

```ts
app.route('/staff/passkeys', passkeyRoutes(auth, { type: 'staff' }));
app.route('/patient/passkeys', passkeyRoutes(auth, { type: 'patient' }));
```

Leaving `type` out, or naming one the instance does not have, is a compile
error (a `TypeError` at wiring in JavaScript).

A page registers a passkey in two requests, the second after the browser's
prompt:

```ts
const issued = await (await fetch('/auth/passkeys/registration-options', { method: 'POST' })).json();
const credential = await navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(issued.options) });
await fetch('/auth/passkeys', {
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify({ challenge: issued.challenge, response: credential.toJSON(), name: 'Laptop' }),
}); // 201 { credentialId, name, … }
```

Signing in is `signIn` (your route), then a second request to
`POST /sign-in` with the `challenge` it answered and the browser's
assertion; the session cookie is set and the answer is `{ id }`:

```ts
const assertion = await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(passkeyOptions) });
await fetch('/auth/passkeys/sign-in', {
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify({ challenge, assertion: assertion.toJSON() }),
});
```

`onSignedIn: (c, signedIn) => c.json({ token: signedIn.token })` answers a
bearer client the token instead (the cookie is set all the same). With
`device`, the route reads the device cookie as the sign-in's `device` and sets
it again, as [the device cookie](#the-device-cookie) describes.

`POST /registration-options` and `POST /step-up` answer a single-use `challenge`,
and `POST /sign-in` sets the session cookie: their responses carry
`Cache-Control: no-store`.

A step-up is `POST /step-up` (`{ challenge, options, expiresAt }`) and
`POST /step-up/confirm` with `{ challenge, assertion }`; always mounted; a user
without a passkey, or a type without an e-mail, is answered 409. It stamps the session the
request presents, like `stepUp.confirm`.

| Thrown | Answered |
| --- | --- |
| `CODE_INVALID` | 401 `{ code, attemptsLeft }` — a wrong, foreign or replayed assertion; the fifth spends the challenge |
| `TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED` | 400 `{ code }` — a missing, spent or lapsed challenge |
| `PASSKEY_INVALID` | 400 `{ code }`, plus `field: 'name'` for a bad name (nothing is spent); a response that did not verify spends its challenge, `reason` stays in your logs |
| `PASSKEY_TAKEN`, `PASSKEY_LIMIT` | 409 `{ code }`; `maxActive` is the cap |
| `EMAIL_UNVERIFIED` | 403 `{ code }` — options or register while the account's e-mail is not proved |
| `SECOND_FACTOR_NOT_ENROLLED` | 409 `{ code }` — no active TOTP, or no passkey for a step-up |
| `STEP_UP_REQUIRED` | 403 `{ code }` — register or remove with a session older than `passkeys.freshWithin`: step up, then retry |

A body that is not JSON, or not an object, reads as `{}`: the core then
refuses the absent field with its own code (`PASSKEY_INVALID` for the name,
`TOKEN_UNKNOWN` for the challenge), never a 500. A missing session on the
routes that need one is 401 with no body.

The routes ask for no CSRF token: the session cookie is `SameSite=Lax`, so a
cross-site `POST` does not carry it. With `sameSite: 'None'` they are exposed,
and the body is read as JSON whatever its `Content-Type`, so a `text/plain`
cross-site form is parsed too. Mount Hono's `csrf({ origin })` before the
sub-app, as for any cookie-authenticated `POST`:

```ts
import { csrf } from 'hono/csrf';

app.use('/auth/passkeys/*', csrf({ origin: ORIGIN }));
app.route('/auth/passkeys', passkeyRoutes(auth));
```

**Rate-limit `POST /sign-in`** per IP with `@softistx/redis` rate limits, like
any anonymous route: the challenge's five attempts bound guessing one
challenge, not a flood of requests.

## Several user types

With `janus({ users: { patient, staff } })`, each type's flows are under its
name, and `session()` takes the type a route admits:

```ts
app.post('/staff/sign-in', async (c) => {
	const { username, password } = await c.req.json();
	sendSession(c, auth, await auth.staff.signIn({ username, password }));
	return c.body(null, 204);
});

app.get('/staff/rota', session(auth, { type: 'staff', required: true }), (c) =>
	c.json(rotaOf(c.var.user.username)), // a staff user: the compiler knows
);
```

A patient's session on `/staff/rota` is anonymous there, and answered 401. The
session stands, and still authenticates the patient on the routes that admit them.
One cookie holds one session: a browser signed in as a patient that signs in
as staff replaces the patient's cookie.

## See also

- [`@softistx/janus` — sessions](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/sessions.md) — lifespans, renewal, the cookie's attributes
- [`@softistx/janus` — API keys](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/api-keys.md) — creating, listing, revoking, lifetimes
- [`@softistx/janus` — errors](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/errors.md) — every code
- [`@softistx/janus` — the second factor](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/second-factor.md) — keys, states, attempts
- [`@softistx/janus` — devices](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/devices.md) — the device token, the event, rotating the keys
- [`@softistx/janus` — sign-in codes](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/sign-in-code.md) — requesting, the challenge, attempts, passwordless types
- [`@softistx/janus` — passkeys](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/passkeys.md) — wiring, registering, the counter rule, the events
- [`@softistx/janus` — social sign-in](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md) — the flow, every case `complete` decides, writing a provider
- [Guarded routes and writing tuples](permissions.md) — `permission()`, `provide()`
- [Troubleshooting](../troubleshooting.md)
