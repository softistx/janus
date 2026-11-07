---
'@softistx/janus-webhooks': minor
'@softistx/janus-webhooks-redis': minor
'@softistx/janus-telemetry': patch
---

Accept the two passkey events, `user.passkeyAdded` and `user.passkeyRemoved`: `webhooks({ types })` and `verifyWebhook` take them (the body carries the user by id, like every event but the social ones), `janus-webhooks-redis` replays them, and `janus-telemetry` classes `PASSKEY_INVALID`, `PASSKEY_TAKEN` and `PASSKEY_LIMIT` as refusals.
