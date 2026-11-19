# @softistx/janus-mail

The e-mails of [`@softistx/janus`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus)'s
flows, ready to send: **e-mail verification, password reset, sign-in code,
sign-in link, a step-up's confirmation code, password changed, e-mail changed, two-factor authentication turned on or
off, a recovery code used, a sign-in from a new device, a welcome to a new user, a sign-up attempted on an existing address, a social account linked or unlinked, and a passkey added or removed**, in English and
French, with your brand
in them. `@softistx/janus` sends no e-mail — its flows answer what to send — and
this package turns that answer into an e-mail and hands it to any
[`@softistx/mail`](https://github.com/softistx/nxgt-mail/blob/develop/packages/mail/README.md) transport.

```ts
import { createMemoryMailer } from '@softistx/mail';
import { janusMail } from '@softistx/janus-mail';

const mail = janusMail({
	mailer: createMemoryMailer(), // in production, a transport: @softistx/mail-smtp, @softistx/mail-resend…
	from: 'noreply@acme.example',
	brand: 'Acme',
	links: {
		verifyEmail: (token) => `https://acme.example/verify?token=${token}`,
		resetPassword: (token) => `https://acme.example/reset?token=${token}`,
		secureAccount: () => 'https://acme.example/account/security',
		getStarted: () => 'https://acme.example/',
		recoveryCodes: () => 'https://acme.example/account/recovery-codes', // optional
		magicLink: (token) => `https://acme.example/sign-in/link?token=${token}`, // optional
		changeEmail: (token) => `https://acme.example/account/email?token=${token}`, // optional
	},
});

await mail.verifyEmail(await auth.verifyEmail.send(user), { name: user.name, locale: user.locale });
```

The e-mails are built with [Maizzle](https://maizzle.com) when **this
package** is built — from
[`@softistx/mail-presets`](https://github.com/softistx/nxgt-mail/blob/develop/packages/mail-presets/README.md),
CSS inlined for mail clients — and shipped as HTML and text. At send time
they are only filled in: your brand, the recipient's name, your links, how
long the link or code lasts, every value escaped. No template engine and no Maizzle run in your server.

> **0.x.** A minor version may still change the surface; the changelog says how.

## Install

The package is public on npmjs. The owner's own applications still install it from their registry `npm.softistx.com`, with the scope pointed at it
in `bunfig.toml` (`NPM_REGISTRY_TOKEN` is the registry's read token, the org
secret `NPM_REGISTRY_TOKEN` in CI, see
[Installing `@softistx` packages](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/troubleshooting.md#installing-softistx-packages)):

```toml
[install.scopes]
"@softistx" = { url = "https://npm.softistx.com/", token = "$NPM_REGISTRY_TOKEN" }
```

```sh
bun add @softistx/janus-mail @softistx/mail @softistx/janus
bun add -d typescript
```

Three peers, all required: `@softistx/mail` (`>=1.5.0 <2`, its transports
included), which defines the `Mailer` port and the errors;
`@softistx/janus` (0.17), whose flows' answers the methods take — types only,
nothing of it is loaded; and `typescript` (6 or 7). **No Maizzle, no Vue, no
Tailwind**: they run at this package's build, not in yours.

The `@softistx/mail` floor, 1.5.0, is tested, not claimed: the package's specs
and its typecheck run on that exact version in the Floors job on every CI run
(today it is also the version the lock holds).

It reads its prebuilt e-mails with `node:fs`: **Node (20 or later), Bun or
Deno**, not an edge runtime. Rebuilding the e-mails from this repository
needs Node `^22.22.3`, `^24.15.0` or `>=26`, for Maizzle — see
[Building](docs/guide/building.md); installing the package needs no build. Like `@softistx/janus`, it expects `"moduleResolution": "bundler"`.

## API

| Export | What it is |
| --- | --- |
| `janusMail(options)` | The e-mails, over your mailer: `verifyEmail`, `resetPassword`, `signInCode`, `magicLink`, `changeEmail`, `stepUp`, `passwordChanged`, `emailChanged`, `twoFactorEnabled`, `twoFactorDisabled`, `recoveryCodeUsed`, `newSignIn`, `welcome`, `signUpAttempted`, `socialLinked`, `socialUnlinked`, `passkeyAdded`, `passkeyRemoved`, `invitation`, `apiKeyExpiring`, and `templates`, `locales` and `fallbackLocale`. Options: `mailer`, `from`, `replyTo?`, `brand` (a name, or `{ name, color?, logoUrl?, supportUrl? }`), `links` (`verifyEmail`, `resetPassword`, `secureAccount`, `getStarted`, and `recoveryCodes?`, `magicLink?` and `changeEmail?`), `locales?`, `fallbackLocale?`, `templates?`, `clock?`. A wrong option is a bare `TypeError`, thrown here |
| `securityNotices({ mail, user, when?, device?, providerLabel? })` | One `janus({ events })` listener that sends the security notices — password, e-mail, second factor, recovery code, new device, social account, passkey: it reads the recipient with `user(id)`, skips a first password, and writes in the account's language. See [Sending every security notice at once](#sending-every-security-notice-at-once) |
| `janusTemplates()` | The twenty default templates alone, each `(variables & { locale }) => Rendered` |
| `JanusMail<L>`, `JanusMailOptions<L>` | What `janusMail()` answers and takes, for the locales `L`. Beside the e-mails, `JanusMail` holds `templates`, `locales` and `fallbackLocale` (the configured one, else `en`, else the first of `locales`), read-only |
| `JanusMailTemplate<V, L>`, `JanusMailTemplates<L>`, `JanusMailTemplateName` | One template (its variables, the locale and the send's optional `preheader`), the twenty of them, and their names |
| `JanusMailBrand`, `JanusMailBrandAssets` | `brand` as an object, `{ name, color?, logoUrl?, supportUrl? }`, and the two optional links every template is given when they are set |
| `JanusMailVariables` | What each template is given: `brand`, `logoUrl?` and `supportUrl?`, and `name`, `link`, `code`, `expiresIn`, `newEmail`, `when`, `recoveryCodesLeft`, `device`, `time`, `location` and `passkeyName`, or `inviter?`, `organization`, `role` and `invitee?`, or `keyName`, `place` and `expiresOn`, as its e-mail needs |
| `JanusMailSendOptions` | The third argument of `verifyEmail`, `resetPassword`, `signInCode`, `magicLink`, `changeEmail`, `stepUp` and `invitation`: `{ expiresIn?, preheader? }`, the expiry and the preheader as text, over the derived and the catalogue's |
| `JanusMailApiKeyExpiringOptions` | The third argument of `apiKeyExpiring`: `{ expiresOn?, timeZone?, preheader? }` — the day as text, the IANA time zone the default day is written in (UTC), and the preheader |
| `JanusMailLocale` | `'en' \| 'fr'`: the locales the defaults are built in |
| `JanusMailLinks`, `Recipient` | The `links` option; who an e-mail is for — `{ name, locale? }` |

Each method answers the mailer's `SentMail` and **rejects with the mailer's
`MailFailure` or `MailRefused`, untouched**: this package defines no error
class. To retry a `MailFailure` or trace each send, wrap the mailer you pass:
`withMailTelemetry(withRetry(mailer), { transport })` — `withRetry` from
`@softistx/mail` 0.8 or later, `withMailTelemetry` from `@softistx/mail/telemetry`
0.9 or later (0.8 names it `withTelemetry`, which 1.0 removed); see
[Sending](docs/guide/sending.md#retrying-and-tracing-the-mailer).

| Method | Sends | To |
| --- | --- | --- |
| `verifyEmail(issued, to, options?)` | `issued` from `auth.verifyEmail.send(user)`; a link from `links.verifyEmail(issued.token)`, and how long it lasts | `issued.email` |
| `resetPassword(issued, to, options?)` | `issued` from `auth.resetPassword.request(email)`, checked for `null`; a link from `links.resetPassword(issued.token)`, and how long it lasts | `issued.email` |
| `signInCode(issued, to?, options?)` | `issued.code` from `auth.signInCode.request(email)`, and how long it lasts — **never the challenge** | `issued.email` |
| `magicLink(issued, to?, options?)` | `issued` from `auth.magicLink.request(email)`, checked for `null`; a link from `links.magicLink(issued.token)`, and how long it lasts. A `TypeError` without `links.magicLink` | `issued.email` |
| `changeEmail(issued, to, options?)` | `issued` from `auth.<type>.changeEmail.send(user, newEmail)`; a link from `links.changeEmail(issued.token)`, how long it lasts, greeting `to.name`. A `TypeError` without `links.changeEmail` | `issued.email`, the **new** address |
| `stepUp(issued, to, options?)` | `issued.code` from `auth.stepUp.request(user)`, narrowed to `via: 'email'`, and how long it lasts, greeting `to.name`, with `links.secureAccount()` — **never the challenge**. A `TypeError` for `via: 'secondFactor'` | `issued.email` |
| `passwordChanged(to)` | A notice, with `links.secureAccount()` | `to.email` |
| `emailChanged(to)` | A notice naming `to.newEmail`, with `links.secureAccount()` | `to.formerEmail` |
| `twoFactorEnabled(to)` | A notice: two-factor authentication was turned on, with `links.secureAccount()` | `to.email` |
| `twoFactorDisabled(to)` | A notice: two-factor authentication was turned off, with `links.secureAccount()` | `to.email` |
| `recoveryCodeUsed(to, { when, recoveryCodesLeft })` | A notice: a recovery code was used, `when`, and how many are left — "You have 9 recovery codes left." — with `links.recoveryCodes()`, else `links.secureAccount()` | `to.email` |
| `newSignIn(to, { device, time, location? })` | A notice: the account was signed in from a new device — which device, `time`, and `location`, "Unknown" ("Inconnu") when left out — with `links.secureAccount()` | `to.email` |
| `welcome(to)` | A welcome to a new user — "Welcome, Ada" — with `links.getStarted()` | `to.email` |
| `socialLinked(to, { provider, when })` | A notice: a social account (`provider`, "Google") was linked, `when` — on `user.socialLinked` — with `links.secureAccount()` | `to.email` |
| `socialUnlinked(to, { provider, when })` | A notice: a social account was unlinked, `when` — on `user.socialUnlinked` — with `links.secureAccount()` | `to.email` |
| `passkeyAdded(to, { passkey, when })` | A notice: a passkey was added — `passkey.name`, the name the user gave it, never its credential id — `when`, on `user.passkeyAdded`, with `links.secureAccount()` | `to.email` |
| `passkeyRemoved(to, { passkey, when })` | A notice: a passkey was removed, `when` — on `user.passkeyRemoved` — with `links.secureAccount()` | `to.email` |
| `invitation(to, { inviter?, organization, role?, link, expiresAt })` | An invitation to join an organisation — who invited (leave `inviter` out for an invitation the system issued, `invitedBy: null` in `@softistx/janus`: « You are invited to join {organization} » / « Vous êtes invité à rejoindre {organization} »), to what, optionally as which `role`, a button to your own accept `link`, and when it expires; opens with « Hello {name}, » (« Bonjour {name}, » in `fr`) when `to.name` is given, with no greeting otherwise | `to.email`, `to.name?` |
| `apiKeyExpiring(to, { key, place, link }, options?)` | A warning: the API key `key.name`, bound to `place` (the display name of `key.bound`), lapses on `key.expiresAt` — a long date in the recipient's locale — with a button to your keys page, `link`. Pass the `ApiKey` that `auth.apiKeys.expiring` answered: its hint is never shown. A `TypeError` for a key already lapsed | `to.email` |
| `signUpAttempted(to, { device?, time? }?)` | To the owner of an address someone tried to sign up with, which already has an account — with `links.getStarted()`; "Unknown" for a device or time you do not give | `to.email` |

The six e-mails of a link or a code say how long it lasts — "This link
expires in 1 hour.", "Ce lien expire dans 1 heure." — from the flow's
`issued.expiresAt`: the time left at send time, rounded to the minute, then
down to the largest whole unit (days, hours or minutes), formatted with
`Intl.NumberFormat` in the recipient's locale. The time is read from
`janusMail({ clock })` — give it the clock you gave `janus({ clock })` —
else the system clock. Pass `{ expiresIn }` to say it yourself, as plain
text in the recipient's language.

## Usage

The examples use `mail` from above, and an `auth` whose user schema has a
`name` and a `locale` beside its `email` — fields of yours, not `janus`'s: pass
whatever your users carry.

### Verifying an e-mail

```ts
const issued = await auth.verifyEmail.send(user); // { token, email, expiresAt }
await mail.verifyEmail(issued, { name: user.name, locale: user.locale });
```

### Resetting a password

```ts
const issued = await auth.resetPassword.request(email);
if (issued !== null) {
	await mail.resetPassword(issued, { name: issued.user.name, locale: issued.user.locale });
}
return new Response(null, { status: 202 }); // the same answer whether or not someone holds the address
```

### Signing in with a code

```ts
import { parseAcceptLanguage } from '@softistx/mail';

const issued = await auth.signInCode.request(email);
if (issued !== null) {
	const wanted = [issued.user.locale, ...parseAcceptLanguage(request.headers.get('accept-language'))];
	await mail.signInCode(issued, { locale: wanted });
	// issued.challenge stays with the visitor — a cookie or the form — never in the e-mail
}
```

### Signing in with a link

```ts
const issued = await auth.magicLink.request(email);
if (issued !== null) {
	await mail.magicLink(issued, { locale: issued.user.locale }); // "Your sign-in link", valid 15 minutes
}
return new Response(null, { status: 202 }); // the same answer whether or not someone holds the address
```

`links.magicLink` should open **a page of yours that spends nothing**, whose
button posts the token to the route calling `auth.magicLink.confirm`: mail
scanners open every link in an e-mail, and one that signs in on `GET` signs
in for the scanner. [`@softistx/janus`'s sign-in link guide](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/magic-link.md)
has that page.

### Confirming a new address — `changeEmail`

```ts
const issued = await auth.changeEmail.send(user, newEmail); // gate it: assertFresh or a step-up
await mail.changeEmail(issued, { name: user.name, locale: user.locale }); // "Confirm your new e-mail address", valid 1 hour
```

The e-mail goes to `issued.email`, which is the **new** address: the account
moves there only when its link is redeemed by `auth.changeEmail.confirm(token)`.
Once it is, `user.emailChanged` fires and `mail.emailChanged` tells the
**former** address (`formerEmail`) — the two e-mails go to two inboxes, and
you send both. `links.changeEmail` is optional and should open **a page of
yours that spends nothing**, whose button posts the token to the route
calling `changeEmail.confirm`, as the sign-in link's does. Uses the
`confirm-new-email` preset of `@softistx/mail-presets` 1.2.0, in English and French.

### Confirming a sensitive action — the step-up

```ts
const issued = await auth.stepUp.request(current.user); // the user of the session
if (issued.via === 'email') {
	await mail.stepUp(issued, { name: current.user.name, locale: current.user.locale }); // "Your confirmation code"
}
return Response.json({ challenge: issued.challenge, via: issued.via }); // the challenge stays with the user
```

A user whose second factor is active confirms with their app
(`via: 'secondFactor'`): there is nothing to send. The e-mail names no
action, and its **Secure my account** button links to
`links.secureAccount()`, for a user who asked for nothing.
[`@softistx/janus`'s step-up guide](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/step-up.md)
has the confirming route.

### Saying the expiry yourself

```ts
await mail.verifyEmail(issued, { name: user.name, locale: 'fr' }, { expiresIn: '24 heures' });
```

### Setting the preheader of one send

```ts
await mail.verifyEmail(issued, { name: user.name }, { preheader: 'Two minutes to confirm your address.' });
```

`preheader` replaces the default e-mail's preheader (the hidden line of the
HTML and the first paragraph of the text) for that send, rendered by
the presets (this needs `@softistx/mail` 1.5.0 or later); left out, the
catalogue's stays. Plain text, in the recipient's language. A custom template
is given it as its `preheader` variable and decides; a blank or non-string
value throws `janusMail.<method>: preheader must be a non-empty string`.

### Telling a user their password or e-mail changed

`@softistx/janus` 0.14 sends `user.passwordChanged` once `changePassword` or
`setPassword` wrote the password — and 0.16 once `signInCode.confirm` or
`magicLink.confirm` dropped a password when proving the e-mail for the
first time, so the inbox's owner hears of a password someone else had set —
and `user.emailChanged` once `update`
changed the e-mail. The e-mail change is told to the **former** address — the
new one belongs to whoever changed it — which the event carries as
`formerEmail`, `null` for a user who had none:

```ts
const auth = janus({
	...config,
	async events(event) {
		if (event.type === 'user.passwordChanged') {
			const user = await auth.get(event.userId);
			await mail.passwordChanged({ name: user.name, locale: user.locale, email: user.email });
		}
		if (event.type === 'user.emailChanged' && event.formerEmail != null) {
			const user = await auth.get(event.userId);
			await mail.emailChanged({ name: user.name, locale: user.locale, formerEmail: event.formerEmail, newEmail: user.email });
		}
	},
});
```

A reset sends `user.passwordReset`, not `user.passwordChanged`: add that type
to the first test to tell a reset too. The examples assume a required e-mail;
with an optional one, an update that removes it has no `newEmail` to name —
see [Sending](docs/guide/sending.md#emailchangedto).

### Telling a user their second factor was turned on or off

`@softistx/janus` sends `user.secondFactorEnabled` once `secondFactor.activate`
made the factor active, and `user.secondFactorDisabled` once
`secondFactor.disable` removed an active one — and, from 0.16, once
`signInCode.confirm` or `magicLink.confirm` removed one when proving the
e-mail for the first time, so the inbox's owner hears of a factor someone else
had set — never for a user who had none. The event names the user by id, so
read the rest from the user:

```ts
const auth = janus({
	...config,
	async events(event) {
		if (event.type === 'user.secondFactorEnabled' || event.type === 'user.secondFactorDisabled') {
			const user = await auth.get(event.userId);
			const to = { name: user.name, locale: user.locale, email: user.email };
			await (event.type === 'user.secondFactorEnabled' ? mail.twoFactorEnabled(to) : mail.twoFactorDisabled(to));
		}
	},
});
```

The link is `links.secureAccount()`, the page where the user manages their
security settings.

### Welcoming a new user

`@softistx/janus` sends `user.created` once `signUp` or `create` inserted the
user. Read the user by id, and welcome them:

```ts
const auth = janus({
	...config,
	async events(event) {
		if (event.type === 'user.created') {
			const user = await auth.get(event.userId);
			await mail.welcome({ name: user.name, locale: user.locale, email: user.email });
		}
	},
});
```

The **Get started** button links to `links.getStarted()`: your home page,
or your sign-in page for an account someone else created. The welcome goes
out before the address is verified; to welcome proven addresses only, send
it on `user.emailVerified` instead — see
[Sending](docs/guide/sending.md#welcometo).

### Telling a user a recovery code was used

`@softistx/janus` sends `user.recoveryCodeUsed` once `secondFactor.recover`
spent a code: a sign-in without the user's phone. The event names the user
by id only, so read the user, and the codes left with
`secondFactor.recoveryCodesLeft` (`@softistx/janus` 0.11):

```ts
const auth = janus({
	...config,
	async events(event) {
		if (event.type === 'user.recoveryCodeUsed') {
			const user = await auth.get(event.userId);
			const recoveryCodesLeft = await auth.secondFactor.recoveryCodesLeft(user);
			if (recoveryCodesLeft === null) return; // the factor was turned off since
			const when = new Intl.DateTimeFormat(user.locale, { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Paris' })
				.format(event.occurredAt);
			await mail.recoveryCodeUsed({ name: user.name, locale: user.locale, email: user.email }, { when, recoveryCodesLeft });
		}
	},
});
```

`when` is text: format it in the recipient's locale and time zone.
`recoveryCodesLeft` is the count, written as a sentence in the recipient's
locale — "You have 1 recovery code left.", "Il ne vous reste aucun code de
récupération." — or the sentence itself, as text. The button links to
`links.recoveryCodes()`, where the user regenerates their codes, and to
`links.secureAccount()` when you give no `recoveryCodes`.

### Sending every security notice at once

`securityNotices({ mail, user })` is the `events` listener for the security
events that have a template, so you write no `switch` of your own:

```ts
import { janusMail, securityNotices } from '@softistx/janus-mail';

const mail = janusMail({ /* mailer, from, brand, links */ });

const auth = janus({
	...config,
	events: securityNotices({
		mail,
		// Read the recipient by id; `null` (the user is gone) sends nothing.
		async user(id) {
			const user = await users.get(id);
			if (user === null) return null;
			return {
				name: user.name,
				email: user.email,
				locale: user.locale,
				// Only `user.recoveryCodeUsed` reads it; `null` sends no notice.
				recoveryCodesLeft: await auth.secondFactor.recoveryCodesLeft(user),
			};
		},
	}),
});
```

| Event | Notice | Sent to |
| --- | --- | --- |
| `user.passwordChanged` (not a first password) and `user.passwordReset` | `passwordChanged` | the account's `email` |
| `user.emailChanged` | `emailChanged`, naming the new `email` (nothing for a user who had no address) | the **former** address, `event.formerEmail` |
| `user.secondFactorEnabled` | `twoFactorEnabled` | `email` |
| `user.secondFactorDisabled` | `twoFactorDisabled` | `email` |
| `user.recoveryCodeUsed` | `recoveryCodeUsed`, with the time and the codes left | `email` |
| `user.newDeviceSignedIn` | `newSignIn`, with the time and the device `device(event, account)` names; nothing without `device` | `email` |
| `user.socialLinked` and `user.socialUnlinked` | `socialLinked` and `socialUnlinked`, with the provider (`providerLabel`) and the time | `email` |
| `user.passkeyAdded` and `user.passkeyRemoved` | `passkeyAdded` and `passkeyRemoved`, with the passkey's name and the time | `email` |

`user.passkeyCloneSuspected` and `user.recoveryCodesRegenerated` have no
template, so they send nothing; any other event is ignored too, so the
listener composes with your own. A first password (`event.first`) is a
sign-up's own and sends nothing.

The notices go out in the account's `locale`, picked among the mail's
locales, else the mail's `fallbackLocale`. The time of an event is
written in that locale and in UTC by default (`when: (at, locale) => text`
writes it in your zone); `device` says which device signed in, since the
event carries only the session: `device: (event, account) => ({ device:
'Firefox on macOS', location? })`.

`janus()` awaits the listener, so the flow that raised the event waits for the
send, an SMTP round trip. A send that fails throws, and janus reports it as a
`JANUS_EVENT_FAILED` warning without failing the flow. See
[Sending](docs/guide/sending.md#securitynotices-mail-user-when-device-providerlabel-).

### Telling a user a new device signed in

`@softistx/janus` 0.17, given `janus({ devices })` and a sign-in's `{ device }`,
answers `newDevice: true` for a device the user had not signed in from, and
sends `user.newDeviceSignedIn`. Send the notice from the sign-in's answer,
where the request is in hand to name the device:

```ts
const signedIn = await auth.signIn({ email, password }, { device: cookie ?? null });
if (signedIn.newDevice) {
	const { name, email, locale } = signedIn.user;
	const time = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Paris' })
		.format(signedIn.session.createdAt);
	await mail.newSignIn({ name, email, locale }, { device: 'Firefox on macOS', time }); // "New sign-in to your account"
}
```

or from the event, which names the user by id alone:

```ts
const auth = janus({
	...config,
	async events(event) {
		if (event.type === 'user.newDeviceSignedIn') {
			const user = await auth.get(event.userId);
			const time = new Intl.DateTimeFormat(user.locale, { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Paris' })
				.format(event.occurredAt);
			await mail.newSignIn({ name: user.name, email: user.email, locale: user.locale }, { device: 'a new device', time });
		}
	},
});
```

Every value is your text, in the recipient's locale: `device` described
from the request's `User-Agent`, `time` formatted in their time zone.
**`@softistx/janus` sees no IP**, so `location` is yours to work out — from a
geo-IP of your own — and an e-mail without one says "Unknown" in its
place: `Location Unknown`, `Lieu Inconnu` in French. The
button links to `links.secureAccount()`.

### Warning that an API key expires soon

With `janus({ apiKeys })`, a daily job reads the keys that lapse within a
week, claims each one — of two jobs running at once, one wins — and sends the
warning. `place` is the display name of the object the key is bound to, which
only your application knows:

```ts
let after: string | null = null;
do {
	const page = await auth.apiKeys.expiring({ within: '7d', after });
	for (const key of page.items) {
		if (!(await auth.apiKeys.markExpiryNotified(key.id))) continue; // another job sent it
		const user = await auth.get(key.userId);
		const place = key.bound ? await workspaceName(key.bound.id) : 'Acme'; // your own lookup of the bound object's display name
		try {
			await mail.apiKeyExpiring(
				{ name: user.name, email: user.email, locale: user.locale },
				{ key, place, link: 'https://acme.example/account/api-keys' },
				{ timeZone: 'Europe/Paris' },
			); // "Your API key CI deploy expires on October 4, 2026"
		} catch (error) {
			// Lapsed since the read: skip it, not the sweep.
			if (!(error instanceof TypeError && error.message.endsWith('the key has already lapsed'))) throw error;
		}
	}
	after = page.nextCursor;
} while (after !== null);
```

The day is `key.expiresAt` as a long date in the recipient's locale —
« 4 octobre 2026 » in French — in `timeZone`, UTC by default; pass
`{ expiresOn: 'Sunday, October 4' }` to say it yourself. Only the key's
`name` and `expiresAt` are read: its hint never reaches the e-mail. A key
already lapsed is a `TypeError`, measured by `janusMail({ clock })`: the key
was claimed first, so that one gets no warning, and the sweep goes on.

### Replacing a template

Any template can be your own function — React Email, a string, another
build — and the defaults stay for the rest:

```ts
const mail = janusMail({
	mailer, from: 'noreply@acme.example', brand: 'Acme', links,
	templates: {
		signInCode: ({ code, locale }) => ({
			subject: locale === 'fr' ? `Votre code : ${code}` : `Your code: ${code}`,
			html: `<p>${code}</p>`,
			text: code,
		}),
	},
});
```

A locale beyond `en` and `fr` takes **every** template: see
[Templates](docs/guide/templates.md) and [Locales](docs/guide/locales.md).

## Traps

**`user.passkeyRemoved` fires once per passkey.** `secondFactor.disable` (and a
first proof that removes an active TOTP) deletes every passkey with the
factor and emits one event for each, so three passkeys are three
`passkeyRemoved` mails. This package does not batch: debounce on
`event.userId` in your listener if you want one. `user.passkeyCloneSuspected`
has no notice here.

**`mail.verifyEmail` is not `changeEmail`'s mail.** `auth.<type>.changeEmail.send`
answers an `IssuedToken` like `verifyEmail.send`, but its link redeems a
change, not a verification, and `mail.verifyEmail(issued)` would say the
wrong thing (and its link, `TOKEN_UNKNOWN`). Send `mail.changeEmail(issued, …)`
to the new address; `mail.emailChanged` tells the former one afterwards.

**Send to `issued.email`, which the methods do.** Never to what the visitor
typed: the flow answers the address the user's record holds, as they
registered it. `emailChanged` goes to `formerEmail` — the address a hijacker
just took the account from.

**Never fire and forget.** `void mail.signInCode(issued)` turns an outage
into an unhandled rejection and a user waiting for an e-mail that never
comes. `await` it, or hand it to a queue that retries — which is also how to
send after answering, as the sign-in code guide advises.

**A welcome sent from `janus({ events })` fails no sign-up.** `janus()`
awaits the listener, but a listener that throws is a `JANUS_EVENT_FAILED`
warning: the user exists, `signUp` answers, and a `MailFailure` is not
thrown to anyone. For a welcome that must arrive, put the event in a queue
that retries, and send from there.

**With open sign-up, welcome on `user.emailVerified`, not `user.created`.**
Whoever signs up picks both the address and the name, and the welcome
writes that name in its subject — "Welcome, <anything>" — so on
`user.created` anyone can make your brand send it to any address. Once the
address is proven, only its owner receives it.

**Every link is required, `getStarted` included — but `recoveryCodes`.**
`links` written for 0.3 has no `getStarted`: a compile error on `links`, and
in JavaScript `janusMail: links.getStarted must be a function`. Add it even
if you never send the welcome. `recoveryCodes` is optional: without it,
`recoveryCodeUsed` links to `secureAccount`.

**The recovery code event carries no count.** `user.recoveryCodeUsed` names
the user only; pass `recoveryCodesLeft` as
`auth.secondFactor.recoveryCodesLeft(user)` answers it, once checked for
`null` — a user whose factor was turned off since has no codes to count, and
`null` is a compile error here. With a locale the defaults are not built in,
pass the sentence rather than the count: the build has no plural for it, and
a count is a `TypeError` at send.

**`node:fs` means no edge runtime, for now.** The default e-mails are inlined
in the JavaScript and rendered from memory, but `@softistx/mail/renderer` still
imports `node:fs`. On an edge runtime, pass every template yourself.

**Bundling the package is fine.** The e-mails travel inside the package's
JavaScript, so `bun build`, esbuild or Vite can bundle `@softistx/janus-mail` into
your server file with no `mails/` folder to deploy. Nothing is
written to disk at run time.

**A link answers a string, at once.** Each `links` function is called at
send time and must return an `http(s)` or `mailto:` URL as a string: an
`async` function or a `URL` object is a compile error, and in JavaScript a
`TypeError` naming the call.
`links`, `from` and `replyTo` are copied when `janusMail()` is called, so
changing them afterwards changes nothing.

**`links.magicLink` is optional, and `magicLink` refuses to send without
it.** An application that sends no sign-in link leaves it out; calling
`mail.magicLink` then throws a `TypeError` —
`janusMail.magicLink: links.magicLink is missing — …` — before anything is
rendered or sent. Unlike `recoveryCodes`, it has no fallback: no other page
can carry the token.

**`links.changeEmail` is optional, and `changeEmail` refuses to send without
it.** An application that lets no user change their address leaves it out;
calling `mail.changeEmail` then throws a `TypeError` —
`janusMail.changeEmail: links.changeEmail is missing — …` — before anything
is rendered or sent. Optional rather than required so that links written
before `changeEmail` keep compiling; there is no fallback, no other page can
carry the token.

**Leave `location` out when you do not know it.** A geo-IP lookup that found
nothing answers `null`, which is a compile error here and, in JavaScript,
`janusMail.newSignIn: location must be a string`: spread it in only when it
is a string — `...(city === null ? {} : { location: city })` — and the
e-mail says "Unknown" in the recipient's locale.

**Check `via` before `stepUp`.** `auth.stepUp.request(user)` answers
`via: 'secondFactor'` — no code, no address — for a user whose second
factor is active. Passed un-narrowed it is a compile error; in JavaScript,
`janusMail.stepUp: via must be 'email' — …`, a `TypeError` before anything
is sent. Unlike `signInCode`, `stepUp` takes the recipient: it greets the
user by name.

**Templates are own properties.** A class's methods live on its prototype
and are refused with a `TypeError`; its fields (`signInCode = (variables) =>
…`) pass.

**A locale beyond `en` and `fr` needs every template.** The defaults are
built in those two only, so `locales: ['en', 'fr', 'de']` without all twenty
templates — `recoveryCodeUsed` included, since 0.5, `magicLink`, since
0.7, `stepUp`, since 0.8, `newSignIn`, since 0.9, `changeEmail`, since 0.10, `signUpAttempted`, since 0.11, `socialLinked` and `socialUnlinked`, since 0.15, `invitation`, since 0.16, `passkeyAdded` and `passkeyRemoved`, since 0.17, and `apiKeyExpiring`, since 0.26 — is a compile error, and a `TypeError` in JavaScript.

**Your colour, per application.** `brand: { name: 'Acme', color: '#0f766e' }`
colours the action button and the links, each nudged to AA in light and dark
(a colour white cannot sit on gets its text near-black or is darkened). Left
out, the button stays neutral near-black. Only `#rrggbb` is taken (either
case): `#fff`, `teal` and the like throw `brand.color must be a colour as
#rrggbb, or left out`. Your own templates are not recoloured. The coloured set
is loaded on the first send that needs it (`@softistx/mail-presets` 1.7.0 also underlines the fallback link under the button, in both sets), so an application without
`brand.color` never reads it; a coloured send is asynchronous like any send.

**The brand's name is text only.** `brand: 'Acme'` is written in the header, the
body and the footer, escaped: no markup. A logo and a help link have their own
fields, `brand: { name: 'Acme', logoUrl: 'https://acme.example/logo.png', supportUrl: 'mailto:help@acme.example' }`:
`logoUrl` replaces the name in the header with an image 32 px high (its width follows), and
`supportUrl` adds the footer's "Need help? Contact us" link, and the line
"Need help? <url>" in the text part. Each is an absolute `http(s)` URL
(`supportUrl` may be a `mailto:` address too): a mail client loads nothing
relative. Both are optional and independent; one left out leaves its part out
of the e-mail, with no gap. They are given to your own templates as
`logoUrl` and `supportUrl`, only when set. The same two links are shown in
every default e-mail, which now also carries a badge for its kind (security,
success or action) and a footer line saying why it was sent.

**Send the flow's answer as it came: `expiresAt` must be a `Date`.** The
expiry is derived from `issued.expiresAt` at send time. A flow's answer that
went through JSON — a job queue — holds a string there, which is a compile
error and, in JavaScript, a `TypeError` (`expiresAt must be a Date`); revive
it with `new Date(...)`, or pass `{ expiresIn }`. An `expiresAt` already past
is a `TypeError` too: the link would not work, so nothing is sent.

**Give `janusMail()` the clock you gave `janus()`.** The time left is
measured against `clock`, the system clock by default. Tests that run
`janus({ clock: fixedClock(...) })` issue an `expiresAt` in the clock's time:
without the same `clock` here, a clock set in the past makes every send an
`expiresAt is past` `TypeError`, and one set ahead a wrong duration.

**Locales are BCP 47 tags: `fr-CA`, never `fr_CA`.** The expiry is
formatted by `Intl` in the locale picked, so a locale `Intl` refuses is a
`TypeError` from `janusMail()`:
[`janusMail: locales must be BCP 47 language tags, as 'fr-CA'`](docs/troubleshooting.md#janusmail-locales-must-be-bcp-47-language-tags-as-fr-ca).

**The expiry is formatted by the runtime's `Intl`.** A locale the runtime has
no data for is formatted in its default language, and French puts a no-break
space between the number and some units, as CLDR says. For a wording of your
own, pass `{ expiresIn }`.

**A failed send is `MAIL_FAILED`; answer it as an outage.** In an HTTP
handler, a `MailFailure` is a `503` — nothing is known to have been sent —
and a `MailRefused` (a `javascript:` link, an address that is not one) is a
bug to fix, never retried:

```ts
import { MailError } from '@softistx/mail';

try {
	await mail.verifyEmail(await auth.verifyEmail.send(user), { name: user.name });
} catch (error) {
	if (error instanceof MailError && error.code === 'MAIL_FAILED') {
		return Response.json({ code: error.code }, { status: 503 });
	}
	throw error;
}
```

The symptoms and fixes are in [troubleshooting](docs/troubleshooting.md).

## Documentation

- [Guides](docs/README.md) — sending, templates, locales and how the e-mails are built
- [Troubleshooting](docs/troubleshooting.md) — every message this package throws, and `MailRefused`
- [Roadmap](docs/roadmap.md) — what is next, and what is not planned

## Type safety, counted

**Seventy-four plausible mistakes, seventy-four refused at compile time.**
Thirteen files hold one `@ts-expect-error` per mistake, beside the calls that
must keep compiling:
[`test/types/send-refusals.ts`](test/types/send-refusals.ts) the eight of a
send, 1 to 8;
[`test/types/option-refusals.ts`](test/types/option-refusals.ts) the fourteen
of `janusMail()`'s options, 9 to 21 and 60, beside adding a language with every
template;
[`test/types/expiry-refusals.ts`](test/types/expiry-refusals.ts) the five of
the expiry and the clock, 22 to 26;
[`test/types/notice-refusals.ts`](test/types/notice-refusals.ts) the four of
the two-factor notices and the welcome, 27 to 30;
[`test/types/recovery-refusals.ts`](test/types/recovery-refusals.ts) the
five of the recovery code notice, 31 to 35;
[`test/types/change-refusals.ts`](test/types/change-refusals.ts) the two of
the e-mail change notice sent on its event, 36 and 37;
[`test/types/magic-link-refusals.ts`](test/types/magic-link-refusals.ts) the
four of the sign-in link, 38 to 41;
[`test/types/step-up-refusals.ts`](test/types/step-up-refusals.ts) the six
of the step-up's code, 42 to 47, beside the names of the templates, held to
the twenty;
[`test/types/new-sign-in-refusals.ts`](test/types/new-sign-in-refusals.ts)
the four of the new sign-in notice, 48 to 51;
[`test/types/change-email-refusals.ts`](test/types/change-email-refusals.ts)
the eight of the e-mail change link, 52 to 59 (60 sits in the options' file, beside the others of `brand`);
[`test/types/security-notices-refusals.ts`](test/types/security-notices-refusals.ts)
the seven of `securityNotices()`, 61 to 67;
[`test/types/preheader-refusals.ts`](test/types/preheader-refusals.ts) the two
of the per-send preheader, 68 and 69; and
[`test/types/api-key-refusals.ts`](test/types/api-key-refusals.ts) the five
of the API key expiry warning, 70 to 74, beside an `ApiKey` as
`auth.apiKeys.expiring` lists it:

1. A sign-in code given to `verifyEmail`: it has no token.
2. A one-time token given to `signInCode`: it has no code.
3. `resetPassword.request`'s answer, not checked for `null` first.
4. `verifyEmail` without the recipient.
5. A recipient without a name.
6. `passwordChanged` without the address to tell.
7. `emailChanged` without the former address.
8. A locale that is not a locale (a number).
9. `links` without `secureAccount`.
10. A link given as a URL rather than a function of the token.
11. `brand` given as an object without its `name`.
12. `brand.logoUrl` given as a number rather than a URL.
13. A template that answers a string rather than `{ subject, html, text }`.
14. A template that reads a variable its e-mail does not have.
15. A template for an e-mail the package does not send.
16. A `fallbackLocale` outside `locales`.
17. A locale beyond `en` and `fr` with only some templates.
18. A default template reused for a locale it is not built in.
19. A template read from `mail.templates` that does not exist.
20. A link computed asynchronously.
21. A link answered as a `URL` object rather than its `href`.
22. A sign-in code without its `expiresAt`.
23. A flow's answer that went through JSON: `expiresAt` a string.
24. `expiresIn` given as a number of seconds rather than the text to show.
25. `expiresIn` given with the recipient rather than as the send's option.
26. `clock` given as a function rather than `@softistx/janus`'s `Clock`.
27. The user event itself given to `twoFactorDisabled`: it has neither a name nor an address.
28. `twoFactorEnabled` given `emailChanged`'s `formerEmail` rather than `email`.
29. The `user.created` event itself given to `welcome`: it has neither a name nor an address.
30. `links` written before the welcome, without `getStarted`.
31. The `user.recoveryCodeUsed` event itself given to `recoveryCodeUsed`: it has neither a name nor an address.
32. `recoveryCodeUsed` without `when` and the count.
33. The count as `recoveryCodesLeft()` answered it, not checked for `null` first.
34. `when` given as the event's `Date` rather than the text in the recipient's locale and time zone.
35. `links.recoveryCodes` given as a URL rather than a function.
36. `user.emailChanged`'s `formerEmail` given to `emailChanged` unchecked: it is `null` for a user who had none.
37. The `user.emailChanged` event itself given to `emailChanged`: it has the former address, but neither a name nor the new one.
38. A sign-in code given to `magicLink`: it has no token, and its challenge must never be mailed.
39. `magicLink.request`'s answer, not checked for `null` first.
40. The token alone given to `magicLink`, rather than what the flow answered.
41. `links.magicLink` computed asynchronously.
42. `stepUp.request`'s answer not narrowed to `via: 'email'`: an app's step-up has nothing to send.
43. A step-up confirmed with the user's app, narrowed to it, given to `stepUp`.
44. A sign-in code given to `stepUp`: it signs in, it confirms no action.
45. A one-time token given to `stepUp`: it has no code.
46. `stepUp` without the recipient: its e-mail greets the user by name.
47. The step-up's `user` given as the recipient when the user type has no name.
48. The `user.newDeviceSignedIn` event itself given to `newSignIn`: it has neither a name nor an address.
49. `newSignIn` without the device and the time.
50. `time` given as the session's `Date` rather than the text in the recipient's locale and time zone.
51. A location lookup's `null` passed as `location`, rather than leaving it out.
52. A sign-in code given to `changeEmail`: it has no token.
53. A step-up's code given to `changeEmail`: it has no token either.
54. The token alone, not what `changeEmail.send` answered.
55. `changeEmail.send`'s answer, not checked for `null`.
56. `changeEmail` without the recipient.
57. A recipient without a name.
58. `links.changeEmail` computed asynchronously.
59. `links.changeEmail` answered as a `URL` object rather than its `href`.
60. `brand`'s `color` given as a number rather than a `#rrggbb` string.
61. `securityNotices` without the `mail`.
62. The mailer given where the `janusMail()` goes.
63. `securityNotices` without `user`: an event names the user by id only.
64. `user` answering an account without the address to tell.
65. `when` taking the time as text rather than the event's `Date`.
66. `recoveryCodesLeft` given as text rather than the count.
67. `device` answering a bare string rather than `{ device }`.

68. `preheader` given as a number rather than the text to show.
69. `preheader` given with the recipient rather than as the send's option.

70. `apiKeyExpiring` without the `place` the key is bound to.
71. `key.expiresAt` as text: a key that went through JSON, not revived.
72. `expiresIn` by habit from the other sends: this one says the day.
73. `expiresOn` as the `Date` rather than the text to show.
74. `apiKeyExpiring` to a recipient without an address.

In JavaScript, 20 to 24, 27 to 29, 31 to 34, 36 to 59, 68, 70, 71, 73 and 74 are a `TypeError` at send
time instead, naming the call or the field, 11, 12, 26, 30, 35 and 60 one from
`janusMail()`, and 61 to 63 one from `securityNotices()`.

[`test/types/variables.ts`](test/types/variables.ts) also holds
`JanusMailVariables` equal to the variables of the build: an e-mail that
gains or loses one fails the typecheck.

## Licence

MIT
