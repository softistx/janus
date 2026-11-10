---
"@softistx/janus-hono": patch
---

Security fix: a response that carries a single-use challenge, a social flow cookie or a session cookie is no longer cacheable. `passkeyRoutes()`'s `POST /registration-options` and `POST /step-up` (`challenge`) and `POST /sign-in` (session cookie), `socialRoutes()`'s start and link redirects (the flow cookie) and its callback once the flow is spent (a session cookie, or `onSecondFactor`'s challenge), and `sendSession()` itself now send `Cache-Control: no-store`. `session()` does the same on the response where it re-sends a renewed session, and only there. The built-in routes never answer a session token in a body; set the header yourself on your own routes that do.
