---
"@softistx/janus-mail": minor
---

The default e-mails adopt the modern design of `@softistx/mail-ui` 1.2.1 and `@softistx/mail-presets` 1.5.1: a badge above the title for the kind of e-mail (success, security or action), a footer that says why it was sent and "Sent by {brand}", restyled buttons and links, and shorter titles on the passkey, social-account and invitation e-mails.

`janusMail({ brand })` also takes `{ name, logoUrl?, supportUrl? }`: `logoUrl` puts an image in the header instead of the name, `supportUrl` adds a "Need help? Contact us" link to the footer and the text part. Both are absolute `http(s)` URLs (`supportUrl` may be `mailto:`), validated at wiring, optional, and given to your templates as `logoUrl` and `supportUrl` only when set. A `brand` string works as before.
