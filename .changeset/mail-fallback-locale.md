---
"@softistx/janus-mail": minor
---

`JanusMail` now exposes `fallbackLocale`, the locale sent when the recipient wants none of `locales` (the configured one, else `en`, else the first of `locales`). `securityNotices` uses it, so the time written by `when(at, locale)` for an account whose locale the mail does not support follows the same fallback as the e-mail's language, instead of always `en`. A hand-written `JanusMail` fake (one not built by `janusMail()`) must add the `fallbackLocale` member.
