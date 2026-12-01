---
'@softistx/janus': patch
---

Pad the refusals of a password sign-in that come after the password matched (`USER_INACTIVE`, `EMAIL_UNVERIFIED`) to one current-cost verify too, like a wrong password: on a stored hash cheaper than the current cost they no longer answer faster than every other refusal. A success is still not padded (it rehashes).
