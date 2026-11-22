---
'@softistx/janus-social': minor
---

A connection record takes an optional `hostedDomain`: the verified ID token's `hd` claim (Google Workspace) must equal it, else the sign-in is refused with `PROVIDER_ERROR`, and `hd` is sent as the authorization hint.
