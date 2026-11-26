---
'@softistx/janus-mongo': minor
---

The API key store now supports key updates and rotation: it implements the optional `update` capability, `updateApiKey(id, patch)`, as one conditional `findOneAndUpdate` (only a standing, not yet replaced key), and stores the new optional `replacedBy` field. **Run `syncMongoApiKeys(db)` before deploying**: the validator the previous sync wrote refuses a document carrying `replacedBy`, so until it runs on every deployment the rotation write fails with `STORE_FAILED`; other updates (name, scopes, details, expiry) are unaffected. No document is rewritten.
