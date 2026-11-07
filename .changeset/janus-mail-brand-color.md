---
'@softistx/janus-mail': minor
---

`janusMail({ brand: { name, color: '#rrggbb' } })` colours the action button and the links of the default e-mails, each nudged to AA in light and dark; a bad value throws `brand.color must be a colour as #rrggbb, or left out`. Built on `@softistx/mail-ui` 1.5.0's `BRAND_COLOR_AT_SEND`: a second, brandable set of e-mails is recoloured at send time with `@softistx/mail/brand-color` and loaded on the first coloured send. Without `brand.color` the neutral set is sent as before, except that `@softistx/mail-presets` 1.7.0 underlines the fallback link. The `@softistx/mail` peer's floor rises to 1.4.0.
