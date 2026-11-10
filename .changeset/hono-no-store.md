---
"@softistx/janus-hono": patch
---

Security fix: a response that carries a single-use challenge or a social flow is no longer cacheable. `passkeyRoutes()`'s `POST /registration-options` and `POST /step-up` (`challenge`), and `socialRoutes()`'s start and link redirects (the flow cookie) and its callback once the flow is spent (a session cookie, or `onSecondFactor`'s challenge) now send `Cache-Control: no-store`. The built-in routes never answer a session token in a body; set the header yourself on your own routes that do.
