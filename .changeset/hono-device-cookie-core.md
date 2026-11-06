---
"@softistx/janus-hono": patch
---

`deviceOf` and `sendDevice` call the device cookie `@softistx/janus` now exports, with the same cookie and API; the peer range on `@softistx/janus` rises to the release that exports it. A `maxAge` outside 0 to 34560000 is written as given, rounded down, instead of throwing above 400 days or leaving `Max-Age` out when negative.
