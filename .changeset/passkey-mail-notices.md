---
'@softistx/janus-mail': minor
---

Add `mail.passkeyAdded(to, { passkey, when })` and `mail.passkeyRemoved(to, { passkey, when })`, notices in English and French for `user.passkeyAdded` and `user.passkeyRemoved`: they show the passkey's name (never its credential id) and when, with a button to `links.secureAccount()`. Nineteen templates now. BREAKING for a custom locale: a locale beyond `en` and `fr` must also pass `passkeyAdded` and `passkeyRemoved`. `user.passkeyRemoved` fires once per passkey when the second factor is disabled; debounce in your listener for a single mail.
