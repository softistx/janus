---
"@softistx/janus-graphql": patch
---

`deviceOf` and `sendDevice` call the device cookie `@softistx/janus` now exports, with the same cookie and API; the peer range on `@softistx/janus` rises to the release that exports it. `sendDevice` throws a `RangeError` when the device cookie's `maxAge` is `NaN`, infinite, negative, or above 34560000 (400 days); it used to write the value given.
