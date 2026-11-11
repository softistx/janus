---
'@softistx/janus-graphql': patch
---

`resendInvitation` and `revokeInvitation` take the same path for a known and an unknown id: `authorize` is asked for both (without `invitation` when the id names none; its answer and errors are ignored there) and an unknown id is `NOT_FOUND`, so a caller cannot tell by timing or by `authorize` side effects whether an id exists. Fixes #614
