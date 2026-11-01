---
'@nxgt/janus-hono': minor
---

Accept API keys on chosen routes: `session(auth, { apiKey: true })` also accepts a key-shaped bearer and sets `c.var.principal` (`via: 'session' | 'apiKey'`) and `c.var.apiKey` (`null` for a session) beside `c.var.user`; `c.var.session` is `null` for a key. New `PrincipalEnv` type, also on `bindJanus`'s `j.session`. `fresh()` refuses a key with `STEP_UP_REQUIRED` (`reason: 'apiKey'`). `bodyOf` and `janusErrors()` carry `maxActive` on `API_KEY_LIMIT` and `field` on `API_KEY_INVALID`. Without the option nothing changes; a computed `apiKey` boolean beside `required: true` leaves `c.var.user` nullable. The routes guide gains an API keys section with a per-key rate-limit recipe keyed on `principal.apiKey.id`. Needs `@nxgt/janus` with `apiKeys`; the peer range moves with the workspace.
