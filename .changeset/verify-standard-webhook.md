---
'@softistx/janus-webhooks': minor
---

Add `verifyStandardWebhook({ secrets, headers, body, toleranceMs?, now? })`, the receiving side for any Standard Webhooks sender: `whsec_` secrets (several, for a rotation), `v1` signatures, a constant-time compare and a replay window. It answers `{ id, timestamp, payload }`, or `null`.
