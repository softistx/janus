---
"@softistx/janus-oauth": minor
---

`/authorize`, `/par` and consent read RFC 9396 `authorization_details`: the parameter is parsed and validated against the resource's types and the client's `authorizationDetailsTypes`, stored on the request (4 KiB cap at `/authorize`, 8 KiB at `/par`), and `AuthorizationView.authorizationDetails` shows it to the consent screen. A request needs at least one scope or one detail, so a resource may offer `scopes: []`. `approve({ authorizationDetails })` allows a subset, element by element and compared canonically (more than asked is `invalid_authorization_details`); the code and the grant hold the allowed details, and a re-consent replaces the grant's and revokes its tokens when it leaves one out. A store that drops the details is a `TypeError` (read back once after the write). The token endpoint, introspection, JWT, refresh, device flow and token exchange do not read the details yet.

Breaking for the types: `AuthorizationView` gains a required `authorizationDetails`, so a hand-built view in a test double must add it.
