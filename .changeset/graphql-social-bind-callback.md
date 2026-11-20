---
'@softistx/janus-graphql': minor
---

`socialResolvers({ bindCallback })` completes the sign-in of a connection whose `redirectUri` is a function (`@softistx/janus-social` 0.10): `socialSignInComplete` calls `bindCallback(callback, { args, ctx })` and hands what it answers, `connections.callback(id, callback)`, to `social.complete`, so a callback is bound to the connection whose URL received it and one bound to another connection is refused. Without the option nothing is bound, as before.
