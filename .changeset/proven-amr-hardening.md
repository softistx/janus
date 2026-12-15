---
'@softistx/janus': patch
---

Harden the proof a server-side caller passes to `signInProven` and `sessions.reauthenticate`: options are read as own plain properties only (an inherited `amr` or a getter is never trusted), the `amr` list is copied by index before it is checked, a proof's `Date` is copied at the call, and a `deviceLabel` drops format, bidi and line-separator characters and is cut by character.
