---
"@softistx/janus": minor
---

`CODE_INVALID` now says when the per-user app-code window frees: once the window shared by `secondFactor.regenerateRecoveryCodes` and `stepUp.confirm` with an authenticator code is spent, the error carries `reason: 'throttled'` and `retryAfter` (seconds), as `CREDENTIALS_INVALID` does, so a client can tell "wait N seconds" from "a new challenge helps". A step-up challenge whose own tries are spent keeps the error as before, with neither.
