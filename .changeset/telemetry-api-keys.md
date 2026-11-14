---
"@softistx/janus-telemetry": minor
---

Traces API keys. The span of `authenticate` that answers a key's principal carries `janus.auth.via: apiKey` and `janus.apiKey.id`; `apiKeys.create` carries the id of the key it made. `janus.apiKey.created` and `janus.apiKey.revoked` are written for `apiKeys.create`, `revoke`, `revokeAll` and `revokeAllBound`, the revoked one with `janus.apiKey.count`. Nothing carries the token, its secret, its hash or its hint.
