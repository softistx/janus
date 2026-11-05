---
'@softistx/janus-mail': minor
---

Add `mail.socialLinked(to, { provider, when })` and `mail.socialUnlinked(to, { provider, when })`, the security notices of a social account linked to, or removed from, a user's account, for `@softistx/janus` 0.38's `user.socialLinked` and `user.socialUnlinked` events. Built in `en` and `fr`, naming the provider and the time, with a button to `links.secureAccount()`. The package now holds sixteen templates: `socialLinked` and `socialUnlinked` join `JanusMailTemplateName`, so a `templates` for a locale beyond `en` and `fr` must pass them too.
