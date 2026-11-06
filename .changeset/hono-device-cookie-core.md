---
"@softistx/janus-hono": patch
---

`deviceOf` and `sendDevice` call the device cookie `@softistx/janus` now exports, with the same cookie and API; the peer range on `@softistx/janus` rises to the release that exports it. `sendSession` and `sendDevice` throw a `RangeError` when the device cookie's `maxAge` is `NaN`, infinite, negative, or above 34560000 (400 days), as it did above 400 days; a negative value used to leave `Max-Age` out and `NaN` was not refused. Hono's other refusals stay, now raised as `TypeError`s by `deviceCookie`: an invalid cookie name, a `__Secure-` name without `secure`, a `__Host-` name without `secure`, with a `path` other than `/` or with a `domain`, and a `;`, CR or LF in `domain`, `path` or `sameSite`.
