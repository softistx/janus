---
'@softistx/janus': minor
---

Add `signToken` and `verifyToken`: signed, expiring tokens (a JSON payload and an expiry under an HMAC-SHA-256, one derived key per purpose, a rotatable key list in the shape `sealerFor` takes, constant-time comparison) for download and unsubscribe links. `verifyToken` answers `null` for any bad token.
