---
'@softistx/janus-oidc': minor
---

`scopeClaims` now adds to the standard scopes instead of replacing them: a key naming `profile`, `email`, `address` or `phone` is joined to that scope's standard claims (no duplicates), so `{ profile: ['department'] }` still releases `name`, `picture` and the rest. Before, such a key dropped the standard claims of the scope. `STANDARD_SCOPE_CLAIMS` is exported (read-only) from the package entry (#1049). To withhold a standard claim, leave it out of what `claims` returns: a scope's list can no longer be narrowed.
