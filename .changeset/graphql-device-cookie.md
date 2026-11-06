---
"@softistx/janus-graphql": minor
---

Adds `deviceOf(request, options?)`, `sendDevice(request, deviceToken, options?)`, `DEVICE_COOKIE` and `DeviceCookieOptions`: a sign-in mutation reads the device cookie and sets it on the response through `useJanus()`, with the names, defaults and options of `@softistx/janus-hono`. They set the cookie over HTTP through Yoga only, as `useJanus()` does: nothing is sent over graphql-ws (they throw over graphql-ws).
