---
'@nxgt/janus-oauth': minor
---

`oauthResolvers({ adminFreshWithin: '5m' })` makes `adminRevokeConnectedApp` require a session that proved who it is within that duration: an older one is `STEP_UP_REQUIRED`. Off by default; `admin` is still checked first. Fixes #347.
