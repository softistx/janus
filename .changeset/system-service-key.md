---
'@softistx/janus': minor
---

`auth.apiKeys.createServiceAsSystem({ actor }, input)` creates a service key from trusted server code with no member and no session. It runs the input checks and `maxActive` with the same refusal codes (each naming `createServiceAsSystem`) and records no creator. It is refused with `API_KEY_REFUSED` unless the new opt-in `apiKeys.service.authorizeSystem({ actor, owner, scopes })` allows it; the member `authorize` hook never sees a non-user. Additive: `createService` and `authorize` are unchanged.
