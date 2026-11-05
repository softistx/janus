---
'@softistx/janus-hono': minor
---

Add `socialRoutes(auth, options)` and `j.socialRoutes(options)`: a Hono sub-app for sign-in through an external provider. `GET /:provider` sets the flow cookie and redirects to the provider; `GET /:provider/callback` completes the flow, sends the session cookie and redirects to the path the flow was started with (a second factor goes to `onSecondFactor`); `POST /:provider/link` and `DELETE /links/:provider/:accountId` link and unlink behind `session()` and `fresh()`. A refusal is a 302 with `?socialError=<code>`, never a body; the flow cookie stays when the core refused before spending the flow, and the redirect path comes only from the core's answer, checked again as a path of your site.
