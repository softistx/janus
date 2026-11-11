---
'@softistx/janus': minor
'@softistx/janus-graphql': patch
'@softistx/janus-hono': patch
'@softistx/janus-telemetry': patch
---

`invitations.list`: `nextCursor` now carries a fingerprint of the list it was issued for (scope, status, role, ref and order). Passed back with another filter or order, it is refused with the new `CursorFilterMismatchError` (`CURSOR_FILTER_MISMATCH`, 400) instead of paging through the other list; a cursor that is not one `list` issued stays `INVALID_CURSOR`. The binding is in the core, so every store has it, and stores still receive and return plain ids. `janus-graphql` answers the new error as `BAD_USER_INPUT`; `janus-hono` and `janus-telemetry` know the code. Cursors are opaque: one held from before this release is `INVALID_CURSOR`, so a client restarts its paging after the upgrade.
