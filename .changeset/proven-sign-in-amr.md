---
'@softistx/janus': minor
'@softistx/janus-telemetry': minor
---

`signInProven` carries a proof made elsewhere: `amr` (RFC 8176, checked) and `authenticatedAt` (not in the future, not older than the session cap) are recorded on the session, and an `amr` with `mfa` skips the second-factor finish. New `auth.sessions.reauthenticate(user, sessionId, { amr, at })` raises a standing session of the user and merges the `amr`, answering `false` for a session that is not theirs. Unknown options are still a `TypeError`. janus-telemetry marks both as proven (`janus.reauthenticate.proven`, `janus.session.reauthenticated`).
