---
"@softistx/janus": minor
"@softistx/janus-mongo": minor
"@softistx/janus-drizzle": minor
---

Search users by e-mail prefix and count them. `list({ emailPrefix })` keeps the users whose e-mail starts with the prefix (case-insensitive, plain text, answered from the logins index in the memory, MongoDB and PostgreSQL stores), and the new `count({ emailPrefix? })` answers the total apart from the page. Store authors: `UserPageRequest` gains an optional `loginPrefix` (now `UserFilter`'s) and `UserStore` gains `countUsers(filter)`, which every store must answer; the conformance suite covers both, with `.`, `+`, `%`, `_` and `\` in the prefix.
