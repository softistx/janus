---
'@nxgt/janus': minor
---

Accept API keys on a request: `auth.authenticate(request, { type?, apiKey: true })` answers a `Principal` (narrow on `via`) and recognises a key-shaped bearer before any session — from `Authorization: Bearer` only: a key in the session cookie or `X-Session-Token` answers `null`, with `apiKey: true` too. A key authenticates while it is not revoked or lapsed and its user is active and of an allowed type; the token is compared by SHA-256 in constant time, nothing is renewed, `lastUsedAt` is written at most once per `lastUsedEvery`, and a key-store outage rejects with `STORE_FAILED`. Without `apiKey: true` the call is unchanged except that a key-shaped bearer answers `null`. `assertFresh` also takes a `Principal`: a key always throws `STEP_UP_REQUIRED` with `reason: 'apiKey'`. `apiKey: true` on an instance wired without `apiKeys` is a `TypeError`.
