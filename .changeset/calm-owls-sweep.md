---
"@softistx/janus-oauth-mongo": patch
---

Hardening: a grant whose stored authorization details cannot be read can now be revoked and listed, for a user, a client or a bound object (`detailsUnreadable: true`), and once revoked it no longer stops a new consent. What uses its access still fails.
