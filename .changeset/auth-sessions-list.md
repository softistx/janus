---
"@softistx/janus": minor
"@softistx/janus-mongo": minor
"@softistx/janus-drizzle": minor
"@softistx/janus-redis": minor
---

List and revoke one user's sessions at the auth level. `auth.sessions.list(user)` answers the standing sessions (`id`, `createdAt`, `authenticatedAt`, `expiresAt`, `device?`, `lastUsedAt?`), newest first; `auth.sessions.revoke(user, sessionId)` ends one and answers `false` for a session that is not the user's. Any sign-in takes `{ deviceLabel }` (a user agent, say), recorded as `device`; `authenticate` sets `lastUsedAt` when it renews a session. The `SessionStore` port gains the optional `listUserSessions(userId, now)` and a third, optional `lastUsedAt` argument on `extendSession`; the Mongo, Drizzle and Redis adapters implement both. `janus-drizzle` needs a migration: two nullable columns on `sessions` (`device`, `last_used_at`). Records written before keep listing. `sessions` is now a reserved user type name, like the other keys of the `janus()` answer.
