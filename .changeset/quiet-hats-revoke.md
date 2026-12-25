---
"@softistx/janus-oauth": minor
---

Hardening: ending a grant no longer depends on reading its stored authorization details. `oauth.grants.list` answers an unreadable grant with `authorizationDetails: []` and the new field `detailsUnreadable: true` (GraphQL: `OAuthConnectedApp.detailsUnreadable`): treat it as holding more than any grant you compare it with, and offer to revoke it. `grants.revoke`, `revokeAllBound` and `grants.undoApproval` work over it; refresh, token issue and consent still fail. Store adapters may honour the optional `{ markUnreadable: true }` argument of `findGrant` and `listUserGrants` (`OAuthGrantReadOptions`, `OAuthGrantSummary`); a store that ignores it behaves as before. If you extract GraphQL operations or compare the schema, `OAuthConnectedApp` gains a field.
