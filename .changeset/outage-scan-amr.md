---
'@softistx/janus': patch
---

Fix the outage scan failing on `sessions/amr.ts`: `provenAt` now brand-checks the proven `Date` with `util.types.isDate` instead of a `try`/`catch`, so no `catch` sits near the session code. Behaviour is unchanged: a non-Date or invalid Date is still a `TypeError`, and the instant is still copied at the call.
