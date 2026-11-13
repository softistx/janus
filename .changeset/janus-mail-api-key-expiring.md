---
'@softistx/janus-mail': minor
---

`mail.apiKeyExpiring(to, { key, place, link }, options?)`: the warning that an API key lapses soon, in English and French, for a daily sweep over `auth.apiKeys.expiring({ within })`. It names the key (`key.name`, never its hint), the place it is bound to (`place`, the display name only the application knows) and the day it lapses, a long date in the recipient's locale from `key.expiresAt` (in `options.timeZone`, UTC by default, or `options.expiresOn` as text), with a button to `link`, the page where the keys are managed. A key already lapsed by `janusMail({ clock })` is refused with a `TypeError`, as is a time zone `Intl` does not know.

There are now twenty templates: with a locale beyond `en` and `fr`, `templates` must also give `apiKeyExpiring` (`brand`, `name`, `keyName`, `place`, `expiresOn`, `link`).
