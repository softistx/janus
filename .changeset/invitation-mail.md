---
'@softistx/janus-mail': minor
---

Add `mail.invitation(to, { inviter, organization, role?, link, expiresAt })`, an invitation e-mail in English and French: who invited, to which organisation, optionally as which role, a button to your own accept page and when it expires. Mail only, janus has no invitation flow. Seventeen templates now: a locale beyond `en` and `fr` must also pass `invitation`.
