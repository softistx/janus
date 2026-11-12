---
'@softistx/janus': patch
---

`passkeys.register` withdraws its passkey (`EMAIL_UNVERIFIED`) when, after the insert, the user's e-mail or its verification date is no longer what the call checked: an e-mail moved and proved again between the check and the insert no longer leaves a passkey registered before that proof. Fails closed.
