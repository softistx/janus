---
'@softistx/janus-graphql': minor
---

`invitations(…, lapsed: JanusInvitationLapsed)` (`EXCLUDE` or `ONLY`) leaves lapsed pending invitations out or keeps only them; `totalCount` follows the same filter and `authorize`'s `page` carries `lapsed`. Needs `@softistx/janus` with the `lapsed` filter. Fixes #598
