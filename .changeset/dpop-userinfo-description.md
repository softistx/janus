---
'@softistx/janus-oidc': patch
---

A refused DPoP proof at userinfo now carries `error_description` (the failed check, never the proof) in the `WWW-Authenticate` challenge and the JSON body, as `authenticateRequest` reports it.
