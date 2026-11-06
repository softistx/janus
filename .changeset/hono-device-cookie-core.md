---
"@softistx/janus-hono": patch
---

`deviceOf` and `sendDevice` call the device cookie `@softistx/janus` now exports, with the same cookie and API; the peer range on `@softistx/janus` rises to the release that exports it. `sendSession` and `sendDevice` throw a `RangeError` when the device cookie's `maxAge` is `NaN`, infinite, negative, or above 34560000 (400 days); above 400 days they threw already, but a negative value used to leave `Max-Age` out and `NaN` was not refused.
