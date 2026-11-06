---
'@softistx/janus-webhooks': minor
'@softistx/janus-webhooks-redis': patch
---

Accept the new passkey event, `user.passkeyCloneSuspected`: `webhooks({ types })` and `verifyWebhook` take it (the body carries the user by id; the `passkey` stays in the process), and `janus-webhooks-redis` replays it.
