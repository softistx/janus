# Sending

This page is for wiring `janusMail()` into an application: what it takes,
what each method sends and to whom, what happens when a send fails, and how
to test it.

```ts
import { janus, createMemoryStores, scryptHasher } from '@softistx/janus';
import { janusMail } from '@softistx/janus-mail';
import { createSmtpMailer } from '@softistx/mail-smtp'; // or any @softistx/mail transport
import { z } from 'zod';

export const auth = janus({
	user: z.object({ email: z.email(), name: z.string(), locale: z.string().nullable() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

export const mail = janusMail({
	mailer: createSmtpMailer({ transporter }), // transporter: nodemailer.createTransport(…)
	from: { name: 'Acme', address: 'noreply@acme.example' },
	replyTo: 'support@acme.example',
	brand: 'Acme',
	links: {
		verifyEmail: (token) => `https://acme.example/verify?token=${encodeURIComponent(token)}`,
		resetPassword: (token) => `https://acme.example/reset?token=${encodeURIComponent(token)}`,
		secureAccount: () => 'https://acme.example/account/security',
		getStarted: () => 'https://acme.example/',
		recoveryCodes: () => 'https://acme.example/account/recovery-codes', // optional
	},
});
```

Create it once, at start-up, beside `janus()`. It reads nothing when called:
the default e-mails are inlined in the package; the first one sent builds a
renderer from them, in memory, and keeps it.

## Options

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `mailer` | `Mailer` | required | The transport every e-mail is handed to |
| `from` | `Address` | required | The sender: `'noreply@acme.example'` or `{ name, address }` |
| `replyTo` | `Address` | none | Where a reply goes, when not to `from` |
| `brand` | `string \| { name, color?, logoUrl?, supportUrl? }` | required | The name the e-mails show, in the header, the body and the footer (text: escaped in the HTML), and optionally `color`, a `#rrggbb` that colours the button and the links (see [Your colour](building.md#your-colour-per-application)), `logoUrl`, the header's logo, and `supportUrl`, the footer's help link: absolute `http(s)` URLs, `supportUrl` also a `mailto:` address. Each left out leaves its part out of the e-mail |
| `links.verifyEmail` | `(token) => string` | required | The page that confirms an address, given the one-time token |
| `links.resetPassword` | `(token) => string` | required | The page that sets a new password, given the one-time token |
| `links.secureAccount` | `() => string` | required | Where a user who made no change secures their account: the notices link to it — the new sign-in's included — and so does the step-up's code, for a user who asked for none |
| `links.getStarted` | `() => string` | required | Where a new user starts — your home page, or your sign-in page for an account someone else created: the welcome's **Get started** button links to it |
| `links.magicLink` | `(token) => string` | none: `magicLink` is a `TypeError` without it | The page a sign-in link opens, given the one-time token. That page spends nothing: its button posts the token to the route that calls `auth.magicLink.confirm` |
| `links.changeEmail` | `(token) => string` | none: `changeEmail` is a `TypeError` without it | The page that confirms a new address, given the one-time token. That page spends nothing: its button posts the token to the route that calls `auth.<type>.changeEmail.confirm` |
| `links.recoveryCodes` | `() => string` | `links.secureAccount` | Where a user regenerates their recovery codes: the recovery code notice links to it, from its **Secure my account** button |
| `locales` | `readonly L[]` | `['en', 'fr']` | The locales sent in — see [Locales](locales.md) |
| `fallbackLocale` | one of `locales` | `'en'`, else the first of `locales` | The locale when the recipient wants none of `locales` |
| `templates` | `Partial<JanusMailTemplates<L>>` | none | Your own templates, over the defaults — see [Templates](templates.md) |
| `clock` | `Clock` from `@softistx/janus` | the system clock | What the time left until a flow's `expiresAt` is measured against — pass the one `janus({ clock })` was given; see [The expiry](#the-expiry) |

Every link is called at send time, and must answer an absolute `http:`,
`https:` or `mailto:` URL: a default template refuses anything else with
`MailRefused`, before the mailer is called. `mailto:` is accepted on purpose:
`secureAccount: () => 'mailto:security@acme.example'` points a user who made
no change at your support desk. A link must be answered synchronously, as a
string — an `async` function or a `URL` object is a compile error in
TypeScript, and a `TypeError` naming the call at send time in JavaScript,
`janusMail.verifyEmail: links.verifyEmail(token) must answer a string`.
Encode a token you put in a query string yourself (`encodeURIComponent`).

`links`, `from` and `replyTo` are copied and frozen when `janusMail()` is
called: what was checked then is what every send uses, and changing your
object afterwards changes nothing.

A wrong option is a bare `TypeError` when `janusMail()` is called, naming the
option and never its value — every message is in
[troubleshooting](../troubleshooting.md#wiring--janusmail).

## The methods

Each method renders its e-mail with its template, hands it to the mailer,
and answers the mailer's `SentMail` (`{ messageId }`).

### `verifyEmail(issued, to, options?)`

```ts
const issued = await auth.verifyEmail.send(user); // IssuedToken: { token, email, expiresAt }
await mail.verifyEmail(issued, { name: user.name, locale: user.locale });
```

Sent to `issued.email`, with the link `links.verifyEmail(issued.token)` and
how long it lasts — see [The expiry](#the-expiry).

### `resetPassword(issued, to, options?)`

```ts
const issued = await auth.resetPassword.request(email); // (IssuedToken & { user }) | null
if (issued !== null) {
	await mail.resetPassword(issued, { name: issued.user.name, locale: issued.user.locale });
}
```

`request` answers `null` for an address nobody holds, and the compiler
refuses `null` here: check it first, and answer the visitor the same either
way. Sent to `issued.email`, with `links.resetPassword(issued.token)` and how
long it lasts.

### `signInCode(issued, to?, options?)`

```ts
const issued = await auth.signInCode.request(email); // IssuedCode: { code, challenge, email, expiresAt, user } | null
if (issued !== null) await mail.signInCode(issued, { locale: issued.user.locale });
```

It reads `issued.code`, `issued.email` and `issued.expiresAt`, **and nothing
else**: the
challenge is the visitor's secret, and neither the default template nor an
override is ever given it. `to` is optional — the e-mail greets nobody by
name — and only its `locale` is read.

### `magicLink(issued, to?, options?)`

```ts
const issued = await auth.magicLink.request(email); // IssuedToken & { user } | null
if (issued !== null) await mail.magicLink(issued, { locale: issued.user.locale });
return new Response(null, { status: 202 }); // the same answer either way
```

`request` answers `null` for an address nobody holds, and for an inactive
user; the compiler refuses `null` here. Sent to `issued.email`, with a
**Sign in** button to `links.magicLink(issued.token)` and how long it lasts —
"This link expires in 15 minutes." `to` is optional — the e-mail greets
nobody by name — and only its `locale` is read.

- **`links.magicLink` is required to send it.** It is optional in
  `janusMail()`, for an application that sends no sign-in link, and without
  it `magicLink` throws a `TypeError` —
  `janusMail.magicLink: links.magicLink is missing — …` — before anything is
  rendered. There is no fallback: only your page can carry the token.
- **Link to a page, never to the route that signs in.** Mail scanners open
  every link in an e-mail; one that signs in on `GET` signs in for the
  scanner, and the user's click answers `TOKEN_SPENT`. The page's button
  posts the token to the route calling `auth.magicLink.confirm` —
  [`@softistx/janus`'s sign-in link guide](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/magic-link.md)
  has it, and [`@softistx/janus-hono`'s routes](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-hono/docs/guide/routes.md#a-link-sent-by-e-mail)
  the same on Hono.
- **A sign-in code is not a link.** Its answer has a `challenge`, the
  visitor's secret, and no `token`: the compiler refuses it here, and
  JavaScript gets `janusMail.magicLink: token must be a string`.

### `changeEmail(issued, to, options?)`

```ts
const issued = await auth.changeEmail.send(user, newEmail); // gate it: assertFresh or a step-up
await mail.changeEmail(issued, { name: user.name, locale: user.locale });
```

Sent to `issued.email`, which is the **new** address — the one the account
moves to, not the one it has — greeting `to.name`: "Confirm your new e-mail
address", a **Confirm my new address** button to
`links.changeEmail(issued.token)`, how long it lasts, and "ignore it if this
was not you: nothing changes". Nothing changes until `auth.changeEmail.confirm`
redeems the token; then `user.emailChanged` fires and
[`emailChanged`](#emailchangedto) tells the **former** address. Two
e-mails, two inboxes, both yours to send.

- **`links.changeEmail` is required to send it.** It is optional in
  `janusMail()`, so links written before it keep compiling, and without it
  `changeEmail` throws a `TypeError` —
  `janusMail.changeEmail: links.changeEmail is missing — …` — before anything
  is rendered. There is no fallback: only your page can carry the token.
- **Link to a page, never to the route that confirms.** Mail scanners open
  every link in an e-mail; one that confirms on `GET` moves the account for
  the scanner. The page's button posts the token to the route calling
  `changeEmail.confirm`.
- **`verifyEmail` is not this e-mail.** Its link redeems a verification
  (`TOKEN_UNKNOWN` for a change token) and it would tell the new address to
  verify, not that the account moves there.

### `stepUp(issued, to, options?)`

```ts
const current = await auth.authenticate(request); // the signed-in user, their session
if (current === null) return new Response(null, { status: 401 });
const issued = await auth.stepUp.request(current.user); // StepUpByEmail, or StepUpByApp with a second factor
if (issued.via === 'email') {
	await mail.stepUp(issued, { name: current.user.name, locale: current.user.locale });
}
return Response.json({ challenge: issued.challenge, via: issued.via }); // the challenge stays with the user
```

The code of a step-up — a signed-in user proving again who they are before
a sensitive action, `@softistx/janus`'s
[step-up guide](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/step-up.md) —
sent to `issued.email`, greeting `to.name`: "Your confirmation code",
"Votre code de confirmation", the code, how long it lasts — "This code
expires in 10 minutes." — and a **Secure my account** button to
`links.secureAccount()`, for a user who asked for nothing. The e-mail names
no action: it says "something sensitive", whatever the route guards.

- **Narrow `via` first.** A user whose second factor is active confirms with
  their app: `request` answers `via: 'secondFactor'`, with no code and no
  address, and there is nothing to send. The compiler refuses the answer
  un-narrowed; JavaScript gets
  `janusMail.stepUp: via must be 'email' — a step-up confirmed with the user's app sends no e-mail`,
  before anything is rendered. A type without `secondFactor` in `janus()`
  answers `via: 'email'` alone, and needs no check.
- **`to` is required**, unlike `signInCode`'s: the e-mail greets the user by
  name, and it is the user of the session, whose name you hold.
- It reads `issued.via`, `issued.code`, `issued.email` and
  `issued.expiresAt`, **and nothing else**: the challenge never reaches a
  template.
- **The link has no fallback, and needs none.** `links.secureAccount` is
  required by `janusMail()`: the notices link to it too.
- **`@softistx/janus` throttles `stepUp.request` per user** (five in 10 minutes by
  default): past that it throws `MAIL_THROTTLED` and there is nothing to send;
  the code last sent still works.
  Limiting per client stays the application's.

### `passwordChanged(to)`

```ts
// On the user event @softistx/janus 0.14 sends once the password is written:
const auth = janus({
	...config,
	async events(event) {
		if (event.type !== 'user.passwordChanged') return;
		const user = await auth.get(event.userId);
		await mail.passwordChanged({ name: user.name, locale: user.locale, email: user.email });
	},
});
```

A notice: the password of the account at `to.email` changed, with a link to
`links.secureAccount()` for a user who did not change it. Send it on the
`user.passwordChanged` event, which `changePassword` and `setPassword` send —
and, from `@softistx/janus` 0.16, `signInCode.confirm` and `magicLink.confirm`
when their first proof of the e-mail dropped a password someone may have set
without holding the inbox. A reset sends `user.passwordReset` instead, never both: to tell a reset too,
send the same notice on that type — `event.type === 'user.passwordChanged'
|| event.type === 'user.passwordReset'`. The event names the user by id
alone, so read the name, the locale and the address from the user.
`setPassword` sends it for a user's first password too — an account created
without one — so the notice then tells them a password was set on their
account, which is worth knowing all the same.

### `emailChanged(to)`

```ts
// On the user event @softistx/janus 0.14 sends when an update changed the e-mail:
const auth = janus({
	...config,
	async events(event) {
		if (event.type !== 'user.emailChanged' || event.formerEmail == null) return;
		const user = await auth.get(event.userId);
		await mail.emailChanged({ name: user.name, locale: user.locale, formerEmail: event.formerEmail, newEmail: user.email });
	},
});
```

Sent to **`formerEmail`**: the owner of the old address is the one to warn,
since whoever changed it already controls the new one. It names `newEmail`,
and links to `links.secureAccount()`. The `user.emailChanged` event is the
one that carries an address — `event.formerEmail`, the e-mail before the
update — since the user read back already holds the new one. It is `null`
for a user who had no e-mail before: there is no former inbox to tell, and
the type refuses it unchecked. The example assumes a required e-mail: with
an optional one, `update` also sends the event when it removes the address,
and the user read back has no `newEmail` to name — check `user.email` first,
and tell the former address your own way or not at all.

### `twoFactorEnabled(to)` and `twoFactorDisabled(to)`

```ts
// On the user events @softistx/janus sends once the write landed:
const auth = janus({
	...config,
	async events(event) {
		if (event.type !== 'user.secondFactorEnabled' && event.type !== 'user.secondFactorDisabled') return;
		const user = await auth.get(event.userId);
		const to = { name: user.name, locale: user.locale, email: user.email };
		await (event.type === 'user.secondFactorEnabled' ? mail.twoFactorEnabled(to) : mail.twoFactorDisabled(to));
	},
});
```

Two notices: two-factor authentication was turned on, or off, for the account
at `to.email`, each with a link to `links.secureAccount()` — the user's
security settings — for a user who did not make the change. Send
`twoFactorEnabled` on the `user.secondFactorEnabled` event, which
`auth.secondFactor.activate` sends once the factor is active, and
`twoFactorDisabled` on `user.secondFactorDisabled`, which
`auth.secondFactor.disable` sends only when it removed an active factor: a
`disable` on a user who had none tells nobody anything. From `@softistx/janus`
0.16, `signInCode.confirm` and `magicLink.confirm` send it too when their
first proof of the e-mail removed a factor someone may have enrolled without
holding the inbox — after `user.passwordChanged`, so the inbox's owner gets
both notices. The event names the user by id alone, so read the name, the
locale and the address from the user. Calling them right after `activate` or
`disable` answered works as well — without the events, check `hasSecondFactor`
before the `disable`.

### `signUpAttempted(to, attempt?)`

```ts
// In your sign-up route, when the address already has an account. Answer the
// visitor exactly as you answer a new sign-up; mail the owner instead.
const owner = await users.findByEmail(form.email);
if (owner !== null) {
	await mail.signUpAttempted(
		{ name: owner.name, locale: owner.locale, email: owner.email },
		{ device: 'Firefox on macOS', time: '29/09/2026 09:12' },
	);
}
```

Tells the owner of an existing account that someone tried to sign up with
their address, with a button to `links.getStarted()` to sign in or reset the
password. It exists for a sign-up that answers the same whether the address is
new or taken, so accounts cannot be enumerated.

- **`to.name` is the existing account's**, never the name typed in the form:
  whoever tried could write anything there, and your brand would send it.
- `device` and `time` are your text, in the recipient's locale, and optional:
  without one the e-mail says "Unknown" ("Inconnu" in French) in its place.
  Do not put what the requester typed in them.
- Throttle it per address: a visitor who repeats the sign-up would otherwise
  make your brand mail the owner each time.
- A wrong argument rejects with a `TypeError` naming the method and the field.

### `socialLinked(to, linked)` and `socialUnlinked(to, unlinked)`

```ts
// On the events @softistx/janus 0.38 sends once a social account is linked or removed.
// They carry the provider (your name for it) and name the user by id alone.
async events(event) {
	if (event.type !== 'user.socialLinked' && event.type !== 'user.socialUnlinked') return;
	const user = await auth.get(event.userId);
	const when = new Intl.DateTimeFormat(user.locale, {
		dateStyle: 'long',
		timeStyle: 'short',
		timeZone: 'Europe/Paris',
	}).format(event.occurredAt);
	const to = { name: user.name, locale: user.locale, email: user.email };
	const notice = { provider: 'Google', when }; // your display name for event.provider
	if (event.type === 'user.socialLinked') await mail.socialLinked(to, notice);
	else await mail.socialUnlinked(to, notice);
},
```

Tell the user a social account was linked to, or removed from, their
account, with a button to `links.secureAccount()`.

- `provider` is the name to show ("Google"): map the event's `provider` — your
  own key for it, never the provider's account id — to it.
- `when` is your text, in the recipient's locale and time zone, from the
  event's `occurredAt`.
- A wrong argument rejects with a `TypeError` naming the method and the field.

### `passkeyAdded(to, added)` and `passkeyRemoved(to, removed)`

```ts
// On the passkey events @softistx/janus sends once a passkey is stored or deleted.
// They carry the passkey (credential id and name) and name the user by id alone.
async events(event) {
	if (event.type !== 'user.passkeyAdded' && event.type !== 'user.passkeyRemoved') return;
	const user = await auth.get(event.userId);
	const when = new Intl.DateTimeFormat(user.locale, {
		dateStyle: 'long',
		timeStyle: 'short',
		timeZone: 'Europe/Paris',
	}).format(event.occurredAt);
	const to = { name: user.name, locale: user.locale, email: user.email };
	const notice = { passkey: event.passkey, when };
	if (event.type === 'user.passkeyAdded') await mail.passkeyAdded(to, notice);
	else await mail.passkeyRemoved(to, notice);
},
```

Tell the user a passkey was added to, or removed from, their account, with a
button to `links.secureAccount()`.

- `passkey` is the event's `passkey`: only its `name`, the one the user gave
  it ("MacBook Touch ID"), is shown. The credential id is never read.
- `when` is your text, in the recipient's locale and time zone, from the
  event's `occurredAt`.
- `user.passkeyRemoved` fires once per passkey, so `secondFactor.disable` on
  an account with three passkeys emits three events. This package sends one
  mail per call and does not batch: debounce on `event.userId` in your
  listener if you want a single mail.
- There is no notice for `user.passkeyCloneSuspected`.
- A wrong argument rejects with a `TypeError` naming the method and the field.

### `invitation(to, invitation, options?)`

`@softistx/janus`' [invitations](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/invitations.md)
create the invitation and its code; this method sends the e-mail, from fields
you hand it (see that guide's recipe for a `janus({ invitations })` instance).

```ts
// Your own invitation record: who, to what, with which role, until when.
const sent = await mail.invitation(
	{ email: 'new@example.com', name: 'Ada', locale: ['fr-CA', 'fr'] }, // name: optional, for the greeting
	{
		inviter: 'Grace Hopper',
		organization: 'Globex',
		role: 'Editor', // optional: leave it out for none
		link: `https://acme.example/invitations/accept?token=${token}`, // your accept page
		expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
	},
);
```

Invites `to.email` to join `organization`, from `inviter`, opening with "Hello
Ada," ("Bonjour Ada," in `fr`) when `to.name` is given and with no greeting
when it is left out or empty (the invitee may have no account yet): "Grace Hopper
invited you to join Globex as Editor on Acme.", an **Accept the invitation**
button to `link`, and how long it lasts.

- `inviter` is optional. Leave it out (or pass `''`) for an invitation the
  system issued (`invitations.issue({ …, invitedBy: null })` in
  `@softistx/janus`, a first administrator created from a script): the e-mail
  names no one, "You are invited to join Globex as Editor on Acme." with the
  subject "You are invited to join Globex" (« Vous êtes invité à rejoindre
  Globex » in `fr`), and the same greeting, button and expiry.
- `link` is the page of your own that accepts the invitation, absolute
  (`http:`, `https:` or `mailto:`, as every link); no `links` entry builds it.
  That page should spend nothing on a GET: a mail scanner opens links.
- `expiresAt` is a `Date` still in the future; the e-mail says "3 days" in the
  recipient's locale. `options.expiresIn` replaces it with your own text.
- `role` is optional text; without it the sentence reads "…join Globex on
  Acme." and says nothing of a role. `inviter`, `organization` and `role` are
  escaped in the HTML, as `to.name` is.
- A wrong argument rejects with a `TypeError` naming the method and the field.

### `apiKeyExpiring(to, expiring, options?)`

Warns the owner of an API key that it lapses soon. `@softistx/janus` lists the
keys and records the notice (`auth.apiKeys.expiring({ within })` and
`auth.apiKeys.markExpiryNotified(id)`, given `janus({ apiKeys })` on a store
with the `expiryNotice` capability); this method sends the e-mail. Run it from
a daily job:

```ts
let after: string | null = null;
do {
	const page = await auth.apiKeys.expiring({ within: '7d', after });
	for (const key of page.items) {
		// Claim first: of two jobs running at once, exactly one gets true.
		if (!(await auth.apiKeys.markExpiryNotified(key.id))) continue;
		const user = await auth.get(key.userId);
		try {
			await mail.apiKeyExpiring(
				{ name: user.name, email: user.email, locale: user.locale },
				{
					key, // the ApiKey as listed: only name and expiresAt are read
					place: key.bound ? await workspaceName(key.bound.id) : 'Acme', // your own lookup of the bound object's display name
					link: 'https://acme.example/account/api-keys', // your keys page
				},
				{ timeZone: 'Europe/Paris' }, // optional, UTC by default
			);
		} catch (error) {
			// A key that lapsed since the read: claimed, so it gets no warning; the sweep goes on.
			if (!(error instanceof TypeError && error.message.endsWith('the key has already lapsed'))) throw error;
		}
	}
	after = page.nextCursor;
} while (after !== null);
```

The e-mail greets `to.name` and says "Your API key CI deploy for Globex on
Acme expires on October 4, 2026.", that the tools using it will lose access,
and that a new key should replace it before then, with a **Manage my API
keys** button to `link` (« Gérer mes clés d’API »). The subject names the key
and the day: "Your API key CI deploy expires on October 4, 2026" (« Votre clé
d’API CI deploy expire le 4 octobre 2026 »).

- `key` is the `ApiKey` that `expiring` answered, or any `{ name, expiresAt }`.
  Its `hint`, `id` and scopes are never read, so none reaches the e-mail.
- `place` is the display name of what the key is bound to (`key.bound` is
  `{ type, id }`, which only your application can name): a workspace, an
  account. For an unbound key, pass your application's name.
- `link` is your page that lists the keys, absolute (`http:`, `https:` or
  `mailto:`, as every link); no `links` entry builds it, so it may point at
  the place's own page.
- The day is `key.expiresAt` written by `Intl.DateTimeFormat` with
  `dateStyle: 'long'` in the recipient's locale and `options.timeZone` (an
  IANA name, UTC by default): "October 4, 2026", « 4 octobre 2026 ».
  `options.expiresOn` replaces it with your own text, and `timeZone` is then
  only checked to be a string. `options.preheader` replaces the preheader, as
  [below](#the-preheader).
- A `key.expiresAt` that is not a valid `Date`, or already past by
  `janusMail({ clock })`, is a `TypeError`, and nothing is sent: a lapsed key
  can no longer be replaced in time. An unknown `timeZone` is a `TypeError`
  too. Any other wrong argument rejects with a `TypeError` naming the method
  and the field.
- `markExpiryNotified` before the send means a send that fails is not
  retried by the next day's job. To retry it, send first and mark after,
  accepting that two concurrent jobs may both send.

### `welcome(to)`

```ts
// On the user event @softistx/janus sends once the user is inserted:
const auth = janus({
	...config,
	async events(event) {
		if (event.type !== 'user.created') return;
		const user = await auth.get(event.userId);
		await mail.welcome({ name: user.name, locale: user.locale, email: user.email });
	},
});
```

Welcomes the new user at `to.email` — "Welcome, Ada", "Bienvenue, Ada", the
name in the subject too — with a **Get started** button that links to
`links.getStarted()`: your home page, or your sign-in page when the account
was created for the user rather than by them. Send it on the `user.created`
event, which `auth.signUp` and `auth.create` send once the user is inserted —
even when `signUp`'s session then fails to open — and never for a sign-up
refused. The event names the user by id alone, so read the name, the locale
and the address from the user. With several user types, check
`event.userType` first: a type with no e-mail has nobody to welcome.

- **It goes out before the address is verified.** A sign-up with a mistyped
  address welcomes whoever holds it, and with open sign-up anyone can make
  your brand send "Welcome, <any name>" to any address. To welcome proven addresses only, send
  it on `user.emailVerified` instead, sent once the address is proven —
  and again after an address changed and was proven anew, so welcome only
  a user you have not welcomed before.
- **A failed welcome fails no sign-up.** `janus()` awaits the listener, but a
  listener that throws is a `JANUS_EVENT_FAILED` warning: the user exists,
  and `signUp` answers as it would have. For a welcome that must arrive, put
  the event in a queue that retries a `MAIL_FAILED`, and send from there.

### `recoveryCodeUsed(to, { when, recoveryCodesLeft })`

```ts
// On the user event @softistx/janus sends once a recovery code is spent:
const auth = janus({
	...config,
	async events(event) {
		if (event.type !== 'user.recoveryCodeUsed') return;
		const user = await auth.get(event.userId);
		const recoveryCodesLeft = await auth.secondFactor.recoveryCodesLeft(user); // @softistx/janus 0.11
		if (recoveryCodesLeft === null) return; // the factor was turned off since
		const when = new Intl.DateTimeFormat(user.locale, {
			dateStyle: 'long',
			timeStyle: 'short',
			timeZone: user.timeZone, // a field of yours, when you keep one
		}).format(event.occurredAt);
		await mail.recoveryCodeUsed(
			{ name: user.name, locale: user.locale, email: user.email },
			{ when, recoveryCodesLeft },
		);
	},
});
```

A notice for the account at `to.email`: a recovery code was used — a
sign-in without the user's phone — at `when`, and how many codes are left,
with a **Secure my account** button. Send it on the `user.recoveryCodeUsed`
event, which `auth.secondFactor.recover` sends once the code is spent, even
when opening the session then fails.

- **`when` is text you write**, in the recipient's locale and time zone:
  "28 septembre 2026 à 14:05". The event's `occurredAt` is when the code
  was spent.
- **`recoveryCodesLeft` is the count, or the sentence.** The event does not
  carry it: `auth.secondFactor.recoveryCodesLeft(user)` reads it after the
  write, the code just spent already out, and answers `null` for a user
  with no active factor — check it, the compiler asks you to. A count is
  written as `@softistx/mail-presets`' plural in the recipient's locale: "You
  have no recovery codes left.", "You have 1 recovery code left.", "Il vous
  reste 9 codes de récupération." — the build's own catalogue, parsed when
  this package is built, and formatted at send time with the locale's
  plural rules. Text is sent as it is: pass the sentence yourself for
  another wording, or a locale the defaults are not built in, where a count
  is a `TypeError`.
- **The link is `links.recoveryCodes()`**, where the user regenerates their
  codes; without it, `links.secureAccount()`. `recoveryCodes` is optional,
  so a `links` written for 0.4 still compiles.

### `securityNotices({ mail, user, when?, device?, providerLabel? })`

```ts
import { securityNotices } from '@softistx/janus-mail';

const events = securityNotices({
	mail,
	user: async (id) => {
		const user = await users.get(id);
		return user === null
			? null
			: { name: user.name, email: user.email, locale: user.locale, recoveryCodesLeft: await codesLeft(user) };
	},
	when: (at, locale) =>
		new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Paris' }).format(at),
	device: (event) => ({ device: describeSession(event.sessionId) }),
});
```

One listener for `janus({ events })` that sends the notices of the security
events that have a template. It returns `(event) => Promise<void>`.

| Event | Notice | To |
| --- | --- | --- |
| `user.passwordChanged` (not a first password), `user.passwordReset` | `passwordChanged` | `email` |
| `user.emailChanged` | `emailChanged` | the former address, `event.formerEmail` |
| `user.secondFactorEnabled`, `user.secondFactorDisabled` | `twoFactorEnabled`, `twoFactorDisabled` | `email` |
| `user.recoveryCodeUsed` | `recoveryCodeUsed` | `email` |
| `user.newDeviceSignedIn` | `newSignIn` | `email` |
| `user.socialLinked`, `user.socialUnlinked` | `socialLinked`, `socialUnlinked` | `email` |
| `user.passkeyAdded`, `user.passkeyRemoved` | `passkeyAdded`, `passkeyRemoved` | `email` |

- **No template, no notice**: `user.passkeyCloneSuspected` and
  `user.recoveryCodesRegenerated` send nothing. Any other event is ignored
  without reading the user, so the listener composes with yours.
- **A first password sends nothing**: `user.passwordChanged` with
  `first: true` is a passwordless account choosing one, which a sign-up
  covers.
- **`user(id, event)` reads the recipient**, since an event names the user by
  id only. It answers `{ name, email, locale?, recoveryCodesLeft? }`; `null`
  or `undefined` (the user is gone) sends nothing. `email` is the current
  address: `user.emailChanged` names it as the new one and writes to
  `event.formerEmail`, and sends nothing for a user who had none.
- **The language is the account's `locale`**, picked among the mail's
  locales as the notices do, else the mail's `fallbackLocale`. The time of the
  event follows the same pick, so an account whose locale the mail does not
  hold gets both in the fallback. Pass `when` to write the time yourself.
- **`recoveryCodesLeft`** is read by `user.recoveryCodeUsed` only. `null` or
  absent (the factor was turned off since) sends no notice.
- **`when(at, locale)`** writes the time (recovery code, new device, social
  account, passkey), in a locale of the mail. Default: the date and the
  time, in UTC, with the zone.
- **`device(event, account)`** says which device signed in, as
  `{ device, location? }`: the event carries only the session. Without
  `device`, or when it answers `null`, `user.newDeviceSignedIn` sends no
  notice.
- **`providerLabel(provider)`** writes the provider's name from the
  application's name for it on the event; default, the name with a capital.
  An event with no provider, or a passkey event with no passkey, sends
  nothing. The passkey's credential id is never read.
- **`janus()` awaits the listener**, so the flow that raised the event waits
  for the send. A failed send rejects with the mailer's failure; janus turns
  it into a `JANUS_EVENT_FAILED` warning and fails no flow (see
  [troubleshooting](../troubleshooting.md#securitynotices-mail-must-be-a-janusmail-and-securitynotices-user-must-be-a-function-that-reads-a-user-by-id)
  for a wrong option, thrown when you call `securityNotices`). For a notice
  that must arrive, queue the event and send from the queue.

### `newSignIn(to, { device, time, location? })`

```ts
// From the sign-in's answer, with @softistx/janus given devices: { keys } and the device cookie:
const signedIn = await auth.signIn({ email, password }, { device: cookie ?? null });
if (signedIn.newDevice) {
	const { name, email, locale } = signedIn.user;
	await mail.newSignIn(
		{ name, email, locale },
		{
			device: describeDevice(request.headers.get('user-agent')), // yours: 'Firefox on macOS'
			time: new Intl.DateTimeFormat(locale ?? 'en', {
				dateStyle: 'long',
				timeStyle: 'short',
				timeZone: 'Europe/Paris', // the user's, when you keep it
			}).format(signedIn.session.createdAt),
			location: 'Lyon, France', // optional: from a geo-IP of yours
		},
	);
}
```

A notice for the account at `to.email`: it was signed in from a device the
user had not signed in from — which device, where and when — with a
**Secure my account** button to `links.secureAccount()`. Send it when a
`@softistx/janus` 0.17 sign-in answers `newDevice: true`, or on the
`user.newDeviceSignedIn` event it sends then — the event names the user by
id alone, so read the name, the locale and the address from the user, and
it carries no request to describe the device from.

- **Every value is your text**, already in the recipient's locale: `device`
  as you describe the request — "Firefox on macOS", "Firefox sur macOS" —
  and `time` formatted in their time zone: "29 septembre 2026 à 09:12".
  The session's `createdAt`, or the event's `occurredAt`, is when it
  happened.
- **`location` is optional, and yours.** `@softistx/janus` sees no IP: a
  location comes from a geo-IP of your own, if you have one. Left out, the
  e-mail says so in the locale it is sent in — `Location Unknown`, `Lieu
  Inconnu` — since every line of the summary is always there. A locale
  beyond `en` and `fr`, sent through templates of your own, gets its
  language's text when it is `en` or `fr` (`fr-CA` gets "Inconnu"),
  and "Unknown" otherwise: pass `location` yourself there. `null` is a
  compile error, and in JavaScript `janusMail.newSignIn: location must be a
  string`: spread it in only when you have one,
  `...(city === null ? {} : { location: city })`.
- **The text part** gives each line of the summary on one line, its label
  then its value — `Device Firefox on macOS`, `Location Unknown`,
  `Time September 29, 2026 at 9:12 AM` — one row per line, with no blank line
  between rows.

## The expiry

`verifyEmail`, `resetPassword`, `signInCode`, `magicLink`, `changeEmail` and `stepUp` say
how long the link or the code lasts — "This link expires in 1 hour.", "Ce code expire dans
10 minutes." The text is `expiresIn`, one of the template's variables,
derived at send time from the flow's `issued.expiresAt`:

1. the time left until `expiresAt`, rounded to the minute — the flow set it a
   moment ago, so an hour is still "1 hour";
2. then **down** to the largest whole unit it holds — days, hours or minutes
   — so, at 30 seconds or more, the e-mail never promises more than half a
   minute beyond what is left; under that, it says "1 minute". 90 minutes is
   "1 hour", 36 hours "1 day";
3. formatted by `Intl.NumberFormat` with `style: 'unit'` and
   `unitDisplay: 'long'`, in the recipient's locale: "3 hours", "3 heures".

With `@softistx/janus`'s defaults, a verification link says "1 day", a reset
link "1 hour", and a sign-in code and a step-up's code "10 minutes".

The time is `janusMail({ clock })`'s — pass the clock `janus({ clock })` was
given, a `fixedClock` in tests — else the system clock:

```ts
import { fixedClock } from '@softistx/janus';

const clock = fixedClock(Date.UTC(2026, 0, 1));
const auth = janus({ /* … */ clock });
const mail = janusMail({ mailer, from, brand: 'Acme', links, clock });
```

To say it yourself — another wording, or a locale the runtime's `Intl` has no
data for — pass `expiresIn` as the third argument, plain text already in the
recipient's language. `expiresAt` is then not read:

```ts
await mail.verifyEmail(issued, { name: user.name, locale: 'fr' }, { expiresIn: '24 heures' });
await mail.signInCode(issued, undefined, { expiresIn: 'ten minutes' });
```

A send whose `expiresAt` is not a valid `Date` — a flow's answer that went
through JSON on its way to a queue holds a string — or is already past, is
a `TypeError`, and nothing reaches the mailer: revive the date with
`new Date(issued.expiresAt)` when the job runs, or pass `expiresIn`.

## The preheader

The line a mail client shows after the subject is the default e-mail's own,
built from the catalogue. The eight methods that take `options` (`verifyEmail`,
`resetPassword`, `signInCode`, `magicLink`, `changeEmail`, `stepUp`,
`invitation`, `apiKeyExpiring`) accept `{ preheader }` to replace it for one send, in the HTML
(its hidden line) and in the text (its first paragraph). The presets apply it
(`@softistx/mail` 1.5.0 or later is required):

```ts
await mail.invitation(to, invitation, { preheader: 'Your team is waiting for you.' });
```

- Left out, the catalogue's preheader stays.
- A blank or non-string `preheader` throws
  [`janusMail.<method>: preheader must be a non-empty string`](../troubleshooting.md#janusmailmethod-preheader-must-be-a-non-empty-string),
  and nothing is sent.
- A [custom template](./templates.md) is given it as its `preheader` variable
  and decides; only the default templates apply it themselves.

## Where each e-mail goes

| Method | To | Never to |
| --- | --- | --- |
| `verifyEmail` | `issued.email` | what the visitor typed |
| `resetPassword` | `issued.email` | the `email` passed to `request` |
| `signInCode` | `issued.email` | the `email` passed to `request` |
| `magicLink` | `issued.email` | the `email` passed to `request` |
| `changeEmail` | `issued.email` — the new address | the user's current address |
| `stepUp` | `issued.email` | an address the client sent |
| `passwordChanged` | `to.email` | — |
| `emailChanged` | `to.formerEmail` | `to.newEmail` |
| `twoFactorEnabled`, `twoFactorDisabled` | `to.email` | — |
| `recoveryCodeUsed` | `to.email` | — |
| `newSignIn` | `to.email` | — |
| `welcome` | `to.email` | — |
| `signUpAttempted` | `to.email` | `attempt.device`, `attempt.time` (optional) |
| `socialLinked`, `socialUnlinked` | `to.email` | — |
| `passkeyAdded`, `passkeyRemoved` | `to.email` | `added.passkey.name`, `added.when` |
| `invitation` | `to.email` | `invitation.expiresAt` (a `Date`) |
| `apiKeyExpiring` | `to.email` | `expiring.key.hint` — never shown |

`issued.email` is the address the user's record holds, as they registered
it; what the visitor typed may differ in case or spacing. The recipient is a
bare address: `to.name` is used in the greeting, not in the `To` header.

Only `subject`, `html` and `text` are read from what a template answers. A
template cannot add a recipient or a header: `to`, `from`, `replyTo` and
`headers` are this package's alone.

## When a send fails

**Every method rejects with the error it met, untouched.** This package
defines no error class and wraps nothing:

| Error | From | Means | Answer |
| --- | --- | --- | --- |
| `MailFailure` (`MAIL_FAILED`) | the mailer | The transport could not hand the e-mail over. Nothing is known to have been sent | A `503`, or a retry from a queue |
| `MailRefused` (`MAIL_REFUSED`) | the renderer, or the mailer | The e-mail itself is wrong: a link that is not `http:`, `https:` or `mailto:`, an address that is not one | A bug to fix; sending it again fails again |
| `TypeError` | this package, or the renderer | A call without the value a flow answered — `janusMail.resetPassword: token must be a string` — or, in JavaScript, a link that is not a string (a compile error in TypeScript) — `janusMail.verifyEmail: links.verifyEmail(token) must answer a string`. For [the expiry](#the-expiry): `janusMail.<method>: expiresAt must be a Date`, `janusMail.<method>: expiresAt is past — the link or code would not work`, `janusMail.<method>: expiresIn must be a string`, `janusMail.<method>: clock.now() must answer a Date`. For [the preheader](#the-preheader): `janusMail.<method>: preheader must be a non-empty string`. For `stepUp`: `janusMail.stepUp: via must be 'email' — …` | A bug to fix — for a past `expiresAt`, issue a new token or code and send that |

`instanceof` holds against the classes of your own `@softistx/mail`, since it is
a peer: one copy defines them.

```ts
import { MailError } from '@softistx/mail';
import { JanusError } from '@softistx/janus';

export async function sendVerification(user: User): Promise<Response> {
	try {
		await mail.verifyEmail(await auth.verifyEmail.send(user), { name: user.name, locale: user.locale });
		return new Response(null, { status: 202 });
	} catch (error) {
		if (error instanceof MailError && error.code === 'MAIL_FAILED') {
			return Response.json({ code: 'MAIL_FAILED' }, { status: 503 }); // offer to send it again
		}
		if (error instanceof JanusError && error.code === 'STORE_FAILED') {
			return Response.json({ code: 'STORE_FAILED' }, { status: 503 });
		}
		throw error; // MAIL_REFUSED and TypeError are bugs: a 500
	}
}
```

**Never fire and forget.** `void mail.signInCode(issued)` turns a failure
into an unhandled rejection. The [sign-in code guide of
`@softistx/janus`](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/sign-in-code.md)
advises sending *after* answering, so the time an answer takes does not tell
whether the address exists: hand the send to a queue that awaits it and
retries a `MAIL_FAILED`, rather than to a promise nobody awaits.

### Retrying and tracing the mailer

Wrap the mailer before you hand it to `janusMail()`: `withRetry`, from
`@softistx/mail` 0.8 or later, retries a `MailFailure` with backoff, reusing one
idempotency key for every attempt, and never retries a `MailRefused` — its
options are `MailRetryOptions` since 1.0, which removed the older name
`RetryOptions`; `withMailTelemetry`, from `@softistx/mail/telemetry` 0.9 or
later (`withTelemetry` on 0.8, removed in 1.0), opens a `mail.send` span
per send. That entry
needs `@opentelemetry/api` installed (an optional peer, loaded by it alone);
with no OpenTelemetry SDK registered, its spans are no-ops. Put telemetry on the outside, so one
send is one span:

```ts
import { janusMail } from '@softistx/janus-mail';
import { withRetry } from '@softistx/mail';
import { withMailTelemetry } from '@softistx/mail/telemetry';
import { createSmtpMailer } from '@softistx/mail-smtp';

export const mail = janusMail({
	mailer: withMailTelemetry(withRetry(createSmtpMailer({ transporter })), { transport: 'smtp' }),
	from: 'noreply@acme.example',
	brand: 'Acme',
	links, // transporter and links: as in the example at the top
});
```

**Two telemetries, unrelated.** `@softistx/telemetry` — which
`@softistx/janus-telemetry` peers — exports `withTelemetry(telemetry, fn)`,
which scopes a telemetry to a block. `mail.send` is recorded through
OpenTelemetry, not `@softistx/telemetry`, so it does not nest under
`@softistx/janus-telemetry`'s spans. `@softistx/mail` 0.9 renamed its decorator
`withMailTelemetry` so the two no longer share a name, and 1.0 removed the
old `withTelemetry` — with `withRendererTelemetry`, which
`@softistx/mail/telemetry` 1.0 names `withMailRendererTelemetry`. On 0.8, import
its `withTelemetry` under another name when a module uses both.

**SMTP ignores the idempotency key**, so a retry after an ambiguous SMTP
timeout can deliver an e-mail twice. If a duplicate sign-in code or reset
link is not acceptable, leave an SMTP mailer unretried (`{ attempts: 1 }`,
or no `withRetry`). See `@softistx/mail`'s
[sending guide](https://github.com/softistx/nxgt-mail/blob/develop/packages/mail/docs/guide/sending.md#retrying--withretry).

## Testing

`createMemoryMailer()` from `@softistx/mail` keeps an outbox, and can be told to
fail:

```ts
import { expect, it } from 'bun:test';
import { fixedClock } from '@softistx/janus';
import { createMemoryMailer, MailFailure } from '@softistx/mail';
import { janusMail } from '@softistx/janus-mail';

// The clock given to janus({ clock }) too: the codes it issues expire ten minutes on.
const clock = fixedClock(Date.UTC(2026, 0, 1, 9));
const expiresAt = new Date(Date.UTC(2026, 0, 1, 9, 10));

const links = {
	verifyEmail: (token: string) => `https://acme.example/verify?token=${token}`,
	resetPassword: (token: string) => `https://acme.example/reset?token=${token}`,
	secureAccount: () => 'https://acme.example/account/security',
	getStarted: () => 'https://acme.example/',
};

it('sends the code, and never the challenge', async () => {
	const mailer = createMemoryMailer();
	const mail = janusMail({ mailer, from: 'noreply@acme.example', brand: 'Acme', links, clock });
	const issued = { code: '042817', challenge: 'secret', email: 'ada@example.com', expiresAt };

	await mail.signInCode(issued, { locale: 'fr-CA' });

	const [sent] = mailer.sent;
	expect(sent?.to).toBe('ada@example.com');
	expect(sent?.subject).toBe('Votre code de connexion : 042817');
	expect(sent?.text).toContain('10 minutes.');
	expect(`${sent?.html}${sent?.text}`).not.toContain('secret');
});

it('says so when the mailer is down', async () => {
	const mailer = createMemoryMailer();
	mailer.failNext();
	const mail = janusMail({ mailer, from: 'noreply@acme.example', brand: 'Acme', links, clock });

	const error = await mail
		.signInCode({ code: '042817', email: 'ada@example.com', expiresAt })
		.then(() => null, (e: unknown) => e); // settled where it is created

	expect(error).toBeInstanceOf(MailFailure);
	expect(mailer.attempts).toBe(1); // tried once: nothing retried in secret
});
```

## See also

- [Templates](templates.md) — replacing an e-mail.
- [Locales](locales.md) — how the locale is picked.
- `@softistx/mail`'s
  [sending guide](https://github.com/softistx/nxgt-mail/blob/develop/packages/mail/docs/guide/sending.md)
  — the `Mailer` port and its errors.
