---
"@softistx/janus-oauth": minor
---

Declare RFC 9396 authorization details types per resource (`resources[url].authorizationDetails`) and opt clients into them (`authorizationDetailsTypes`). The server parses, bounds and validates `authorization_details`, refuses bad ones with `invalid_authorization_details`, and advertises `authorization_details_types_supported`. The authorization and token flows do not read them yet.
