---
'@softistx/janus': minor
---

Import an older system's invitation history with `auth.invitations.importHistory(records, { dryRun })`: accepted, revoked and lapsed pending invitations are copied in as history, with no event, mail or code. Idempotent by `(scope, key)` (the id is derived from them), reported per record (`inserted`, `present`, `refused` with a `reason`), at most 1000 records per call. The invitation store conformance suite gains a case for a `codeHash` that is not hex. See [Migrating invitations](docs/guide/migrating-invitations.md). Fixes #599.
