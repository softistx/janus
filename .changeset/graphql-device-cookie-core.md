---
"@softistx/janus-graphql": patch
---

`deviceOf` and `sendDevice` call the device cookie `@softistx/janus` now exports, with the same cookie and API; the peer range on `@softistx/janus` rises to the release that exports it. `sendDevice` throws a `RangeError` when the device cookie's `maxAge` is `NaN`, infinite, negative, or above 34560000 (400 days), where it used to write the value given. It also gains Hono's guards and throws a `TypeError` for an invalid cookie name, a `__Secure-` name without `secure`, a `__Host-` name without `secure`, with a `path` other than `/` or with a `domain`, and a `;`, CR or LF in `domain`, `path` or `sameSite`.
