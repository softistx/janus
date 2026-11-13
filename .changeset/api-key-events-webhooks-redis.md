---
"@softistx/janus-webhooks-redis": minor
---

Reads back `user.apiKeyCreated` and `user.apiKeyRevoked` deliveries, the two types `@softistx/janus` now sends. A 0.10.x or earlier process claiming a delivery of either is `STORE_FAILED`: upgrade every process together.
