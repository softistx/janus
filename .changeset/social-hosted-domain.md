---
'@softistx/janus-social': minor
---

A connection record takes an optional `hostedDomain`: the verified ID token's `hd` claim (Google Workspace) must equal it, else the sign-in is refused with `PROVIDER_ERROR`, and `hd` is sent as the authorization hint. `google({ hostedDomain })` now uses the same check: the option is normalised (`Acme.com` works; it used to never match) and the `hd` claim is compared as lowercase ASCII. A `google()` `hostedDomain` that is not a bare domain is now a `TypeError` at wiring.
