---
'@softistx/janus': minor
---

An absolute session lifetime: `session: { absolute: '30d' }` on a user type refuses a session older than the cap since it was opened, however recently it was used, and no renewal extends it past the cap. A `lifespan` longer than the cap ends at the cap. Absent, nothing changes. It also applies to `stepUp.confirm`.
