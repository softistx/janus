---
'@softistx/janus-drizzle': minor
---

**Apply the migration before you deploy: without it every user read, so every sign-in, fails** (`STORE_FAILED`, `column "social_links_since" does not exist`).

```sql
alter table users add column social_links_since timestamp(3) with time zone;
```

The column keeps `UserRecord.socialLinksSince`, written when `social.unverifiedHolder: 'replace'` takes over an unverified account (`@softistx/janus`).
