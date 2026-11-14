---
"@softistx/janus": minor
---

`user.apiKeyCreated` and `user.apiKeyRevoked` user events, in `UserEventType`. `apiKeys.create` sends the first once the key is stored. Every path that revokes keys sends the second: `apiKeys.revoke`, `apiKeys.revokeAll`, `apiKeys.revokeAllBound`, and the password reset and first proof of an e-mail that revoke the user's keys. A bulk revoke sends ONE event carrying the new `count` (on `UserEvent` and `EventExtras`, `user.apiKeyRevoked` only, in the process like `formerEmail`); a call that revokes nothing, a key already revoked included, sends none. The events name the user (`userId`, `userType`) and never a key id or a secret. `revoke`, `revokeAll` and `revokeAllBound` read the user once before the write, and only when a listener is set. A `switch` on `event.type` that was exhaustive now needs the two cases.
