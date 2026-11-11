---
'@softistx/janus-graphql': patch
---

The `invitations` list's `BAD_USER_INPUT` refusals carry `extensions.field` naming the argument (`status`, `role`, `ref`, `limit`), and so do `INVALID_CURSOR` and `CURSOR_FILTER_MISMATCH` (`after`). Fixes #613
