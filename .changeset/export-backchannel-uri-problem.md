---
'@softistx/janus-oauth': minor
---

Export `backchannelUriProblem(uri)`, the back-channel logout URI rule that `/register` and `createClient` already apply. It returns the problem as a word or `null`, like `redirectUriProblem`, so an application can check a URI before it registers a client.
