---
'@softistx/janus': minor
'@softistx/janus-mongo': minor
'@softistx/janus-drizzle': minor
---

Social sign-in hardening. When `social.unverifiedHolder: 'replace'` takes over an
unverified account, the first proof also writes `user.socialLinksSince`, and a
social link older than it is refused from then on (`FLOW_MISMATCH`) and deleted,
should its deletion have failed during the takeover. `social.unlink` does not
count such a link as a way in, and `copyCredentials` does not copy it. Users
without the field are unchanged.

**Custom store adapters:** keep `UserRecord.socialLinksSince` — persist it on
insert and on the patch that carries it, read it back, and leave it absent when
unset. The conformance case `users.socialLinksSinceSlot` fails a store that
drops it.

**Before deploying:** `@softistx/janus-mongo`, run `syncMongoStores`;
`@softistx/janus-drizzle`, apply the migration adding `users.social_links_since`.
