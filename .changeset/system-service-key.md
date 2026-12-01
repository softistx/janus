---
'@softistx/janus': minor
---

`auth.apiKeys.createServiceAsSystem({ actor }, input)` creates a service key from trusted server code with no member and no session. It still runs the input checks, `apiKeys.service.authorize` (told `system: true` and `user: { id: actor, type: 'system' }`) and `maxActive`, with the same refusal codes, and records no creator. Additive: `createService` is unchanged.
