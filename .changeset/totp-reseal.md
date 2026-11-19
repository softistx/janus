---
'@softistx/janus': minor
---

feat(janus): add `secondFactor.reseal` to seal TOTP secrets again under the current key ([#915](https://github.com/softistx/nxgt-janus/issues/915)). `reseal({ batch?, after? })` visits one page of the type's users (default and at most 100), seals each secret that an older key sealed under the first of `secondFactor.keys`, and answers `{ scanned, resealed, current, skipped, unreadable, nextCursor }`; loop on `nextCursor` until it is `null`. Idempotent, resumable, and safe to run twice at once: each write is conditional on the version read, and a user who changed meanwhile is counted `skipped` (run again). A secret no held key opens is counted `unreadable` and left alone. `SecondFactorResealed` is exported.

Additive: no store contract changes, so no adapter needs anything. Recovery codes are hashes and still cannot be sealed again.
