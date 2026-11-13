# Roadmap

Where `@softistx/janus-mail` is heading. A direction, not a commitment: there are
no dates here, and the version something shipped in is the only number.

## Now

Nothing yet.

## Next

- **The other presets of `@softistx/mail-presets` 0.4.0** — `account-deleted`,
  after a user is deleted, once `@softistx/janus` has a deletion a link can
  undo; and `invitation-accepted`, which tells the inviter when
  `@softistx/janus` emits `invitation.accepted`.

## Later

- **More built-in languages** — each one a catalogue of the presets'
  messages, so a locale beyond `en` and `fr` no longer requires every
  template.
- **Your colours at build time** — your own palette, from a Maizzle build of
  your own over the same presets, read by the same renderer. (A logo and a
  help link need no build: see `brand` below.)

## Not planned

- **An error class of its own** — a send rejects with the mailer's
  `MailFailure` or `MailRefused`, untouched, so one `instanceof` against
  `@softistx/mail` answers every failure, whichever package sent the e-mail.
- **Retries or a queue** — a retry is the application's decision, made where
  it can see it; hand a send to a queue that retries a `MAIL_FAILED`, or pass
  a mailer wrapped in `@softistx/mail`'s `withRetry` (0.8 or later).
- **Sending from inside `janus()`** — `@softistx/janus` stays free of e-mail:
  its flows answer what to send, and this package is called with that answer.
  An application that sends its own way needs neither this package nor a
  hook to turn off.
- **The challenge in an e-mail** — a sign-in code's or a step-up's e-mail
  carries the code and never the challenge, not even through an override.

## Shipped

Newest first; from the first release on, the package's CHANGELOG holds every one.

- **The API key expiry warning** — `apiKeyExpiring(to, { key, place, link })`,
  in English and French: which key, the place it is bound to, the day it
  lapses in the recipient's language, and a button to your keys page. Pairs
  with `@softistx/janus`'s `apiKeys.expiring` and `markExpiryNotified`.

- **The per-send preheader is rendered by the presets** — `{ preheader }` is a
  run-time variable of the default e-mails (`@softistx/mail` 1.5.0,
  `@softistx/mail-presets` 1.8.0), not a rewrite of the rendered e-mail.
- **`securityNotices({ mail, user })`** — one `janus({ events })` listener that
  sends every security notice that has a template — password, e-mail, second
  factor, recovery code, new device, social account, passkey — in the
  account's language, skipping a first password; `user(id)` reads the
  recipient.

- **`brand.color` per application** — `janusMail({ brand: { name, color:
  '#rrggbb' } })` colours the action button and the links, nudged to AA in
  light and dark, from a second build recoloured at send time with
  `@softistx/mail/brand-color` (`@softistx/mail` 1.4.0, `@softistx/mail-ui`
  1.5.0). Without it the neutral button is unchanged; the coloured set is a
  lazily loaded chunk of about 620 KB.

- **Lead-in callouts** — the passkey-added and social-linked e-mails show
  "Not you?" as a bold lead-in then the action, from
  `@softistx/mail-presets` 1.6.0's `presetLeadIns`, on `@softistx/mail-ui`
  1.4.0.
- **The modern mail design, your logo and your help link** — 0.18.0. The
  nineteen e-mails get a badge for their kind (success, security or action), a
  footer that says why they were sent, restyled buttons and links, and
  shorter titles on the five of this package's own. `janusMail({ brand: {
  name, logoUrl?, supportUrl? } })` puts your logo in the header and a "Need
  help? Contact us" link in the footer and the text part; each left out leaves
  its part out, with no gap, and a `brand` string works as before. Your own
  templates are given `logoUrl` and `supportUrl` when set.

- **Passkey notices** — 0.17.0. `passkeyAdded` and `passkeyRemoved`, in English and French: an e-mail when a passkey is added to an account and when one is removed.
- **The invitation e-mail** (next minor) — `invitation(to, { inviter?,
  organization, role?, link, expiresAt })`, in English and French: it invites
  an address to join an organisation — who invited, to which, optionally as
  which role, a button to your own accept page, and how long the invitation
  lasts, and a greeting by name when `to.name` is given. `inviter` is optional: left out, for an invitation the system issued (`invitedBy: null`), the e-mail names no one. Mail only: `@softistx/janus`' invitations issue and accept the
  invitation, and your listener on `invitation.issued` and `invitation.resent`
  sends this e-mail and hands over every field. Seventeen e-mails now, and seventeen templates to pass for a locale
  beyond `en` and `fr`.

- **Social account notices** (next minor) — `socialLinked(to, { provider,
  when })` and `socialUnlinked(to, { provider, when })`, in English and
  French: they tell a user a social account was linked to, or removed from,
  their account, from `@softistx/janus` 0.38's `user.socialLinked` and
  `user.socialUnlinked` events. Sixteen e-mails now, and sixteen templates to
  pass for a locale beyond `en` and `fr`.

- **Moved to `@softistx` on GitHub Packages** (next minor) — formerly
  the `@nxgt` scope on npm; same names under the new scope, published privately.

- **A sign-up attempted e-mail, v0.11.0.** `signUpAttempted(to, { device?,
  time? })`, built from `@softistx/mail-presets` 1.3.0's `sign-up-attempted` in
  English and French: it tells the owner of an address that someone tried to
  sign up with it, for a sign-up that answers the same whether the address is
  new or taken. A missing device or time reads "Unknown". Fourteen e-mails
  now, and fourteen templates to pass for a locale beyond `en` and `fr`.

- **A changeEmail link template, v0.10.0.** `changeEmail(issued, to, options?)`,
  built from `@softistx/mail-presets` 1.2.0's `confirm-new-email` in English and
  French: send what `@softistx/janus` 0.23's `auth.<type>.changeEmail.send(user,
  newEmail)` answered to `issued.email`, the new address — "Confirm your new
  e-mail address", that the account moves there, how long the link lasts, and
  to ignore it if the reader did not ask. Its link is the new, optional
  `links.changeEmail(token)`; without it the send is a `TypeError`.
  `emailChanged` still tells the former address once the link is redeemed.
  Thirteen e-mails now, and thirteen templates to pass for a locale beyond
  `en` and `fr`.

- **A readable summary and a location in words, v0.9.1.** Built with
  `@softistx/mail-config` 1.0.2 and `@softistx/mail-presets` 1.1.1, the text part of
  `newSignIn` gives each row of its summary on one line — `Device Firefox on
  macOS` — with no blank line between rows, where it split each into a label
  line and a value line. A new sign-in sent without `location` says
  "Unknown" — `Location Unknown`, `Lieu Inconnu` in French — in the
  recipient's locale, where it showed `—`.

- **The new sign-in notice, v0.9.0.** `newSignIn(to, { device, time,
  location? })`, built from `@softistx/mail-presets` 1.1.0's `new-sign-in` in
  English and French — "New sign-in to your account", which device, where
  and when, and a **Secure my account** button to `links.secureAccount()`:
  send it when an `@softistx/janus` 0.17 sign-in answers `newDevice: true`, or
  on `user.newDeviceSignedIn`. Every value is your text in the recipient's
  locale; `@softistx/janus` sees no IP, so `location` is yours, and `—` without
  one. Twelve e-mails now, and twelve templates to pass for a locale beyond
  `en` and `fr`.

- **The step-up's code, v0.8.0.** `stepUp(issued, to, options?)`, built
  from `@softistx/mail-presets` 1.1.0's `confirm-action` in English and French:
  send what `@softistx/janus`'s `auth.stepUp.request(user)` answered, once
  narrowed to `via: 'email'`, to `issued.email` — "Your confirmation code",
  the code, how long it lasts, and a **Secure my account** button to
  `links.secureAccount()` for a user who asked for nothing. A step-up
  confirmed with the user's app sends nothing, and is refused. Eleven
  e-mails now, and eleven templates to pass for a locale beyond `en` and
  `fr`.

- **The sign-in link, v0.7.0.** `magicLink(issued, to?, options?)`, built
  from `@softistx/mail-presets` 1.0.1's `magic-link` in English and French:
  send what `@softistx/janus` 0.15's `auth.magicLink.request(email)` answered,
  to `issued.email`, its button built by the new, optional
  `links.magicLink(token)` and its expiry read from `issued.expiresAt` —
  "This link expires in 15 minutes." Without `links.magicLink`, the send is
  a `TypeError`. Ten e-mails now, and ten templates to pass for a locale
  beyond `en` and `fr`.

- **The change notices on their events, v0.6.0.** `passwordChanged` and
  `emailChanged` are sent from `@softistx/janus` 0.14's `user.passwordChanged`
  and `user.emailChanged` events, as the two-factor notices are, rather than
  after the call: whoever changed the password or the e-mail, the user is
  told. `emailChanged` goes to the event's `formerEmail`, the inbox the
  account just left, and the compiler refuses it unchecked for `null`.

- **The recovery code notice, and a readable link in both modes, v0.5.0.**
  `recoveryCodeUsed(to, { when, recoveryCodesLeft })`, built from
  `@softistx/mail-presets` 1.0.0's `recovery-code-used` in English and French:
  send it on `@softistx/janus`'s `user.recoveryCodeUsed` event, with the count
  `auth.secondFactor.recoveryCodesLeft(user)` reads (`@softistx/janus` 0.11),
  written as the preset's plural in the recipient's locale — "You have 1
  recovery code left." Its button links to the new, optional
  `links.recoveryCodes()`, else `links.secureAccount()`. Nine e-mails now,
  and nine templates to pass for a locale beyond `en` and `fr`. The link
  under the button is a blue of each mode's own — 6.70:1 on the light card,
  where it read 2.63:1, and 9.89:1 on the dark one — from `@softistx/mail-ui`
  1.0.0's `color-info-dark`. The `@softistx/mail` peer widens to `>=0.1.0 <2`,
  so `@softistx/mail` 1.0 and its transports are admitted; the manifest is still
  format 1.
- **Muted text at 4.5:1 or more in both modes, v0.4.1.** Under dark mode the
  sign-in code's box is a slate a step above the dark card with light code on
  it, 9.85:1, and the muted text turns light, 13.31:1 on the page and
  12.01:1 on the card; in light mode
  the muted grey is a shade darker, 4.53:1 on the page and 4.56:1 on the
  notices' alerts at the least. Built from `@softistx/mail-ui` 0.7.0 and
  `@softistx/mail-presets` 0.4.3; the text parts, subjects and variables are
  unchanged, the manifest is still format 1, and the `@softistx/mail` peer stays
  `>=0.1.0 <1`.
- **The welcome e-mail, v0.4.0.** `welcome(to)`, built from
  `@softistx/mail-presets` 0.4.2's `welcome` in English and French — "Welcome,
  Ada" — with a **Get started** button linking to the new
  `links.getStarted()`: send it on `@softistx/janus`'s `user.created` event.
  `links` now requires `getStarted`, and a locale beyond `en` and `fr` takes
  eight templates.

- **A sign-in code box that is not a light slab in dark mode, v0.3.2.** Under
  dark mode the code's box is a mid slate, 6.95:1 against the dark card, with
  the near-black code at 7.76:1 on it, and the page behind the card is darker
  again; light mode, the text parts, subjects and variables are unchanged.
  Built from `@softistx/mail-ui` 0.6.0 and `@softistx/mail-presets` 0.4.2; the
  manifest is still format 1, and the `@softistx/mail` peer stays `>=0.1.0 <1`.
- **A button that shows in dark mode, v0.3.1.** Under dark mode the button
  is near-white with near-black text, no longer a near-black one that all but
  vanished on the dark card; light mode, the text parts, subjects and
  variables are unchanged. Built from `@softistx/mail-ui` 0.5.0,
  `@softistx/mail-presets` 0.4.1 and `@softistx/mail-i18n` 0.6.0; the manifest is
  still format 1, and the `@softistx/mail` peer stays `>=0.1.0 <1`.
- **The two-factor notices, v0.3.0.** `twoFactorEnabled(to)` and
  `twoFactorDisabled(to)`, built from `@softistx/mail-presets` 0.4.0's
  `two-factor-enabled` and `two-factor-disabled` in English and French, each
  linking to `links.secureAccount()`: send them on `@softistx/janus` 0.9's
  `user.secondFactorEnabled` and `user.secondFactorDisabled` events. Seven
  e-mails now, and seven templates to pass for a locale beyond `en` and `fr`.
