---
"@softistx/janus-webhooks": minor
---

Posts `user.apiKeyCreated` and `user.apiKeyRevoked`, which `types`, `verifyWebhook` and the queue conformance cases now know. The body is the user alone, as for every event without a provider: `count` stays in the process. A receiver on an older version refuses both types: give its endpoint the `types` it knows until it is upgraded.
