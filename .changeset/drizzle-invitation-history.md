---
'@softistx/janus-drizzle': patch
---

Document that `deleteExpiredInvitations` deletes every status, so a table holding invitation history imported with `importHistory` must not have it scheduled unscoped. See #599.
