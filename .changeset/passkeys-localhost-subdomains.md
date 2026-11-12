---
'@softistx/janus': minor
---

Accept `http` passkey origins on `*.localhost` subdomains in development: `passkeys.origins` now allows `http://<name>.localhost` on any port (for example `http://tenant.app.localhost:3000`, with that host or a parent as `rpId`) beside `http://localhost` and `http://127.0.0.1`. Browsers treat every `*.localhost` host as a secure context, so a multi-tenant development setup keeps passkeys on. Any other `http` host is still refused, and an origin must still be on `rpId`.
