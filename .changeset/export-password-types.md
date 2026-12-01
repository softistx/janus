---
'@softistx/janus': patch
---

`PasswordApi` and `ResetPasswordApi`, the types of the password operations (`signIn`, `signUp`, `resetPassword.request`, …), are documented and measured as part of the `@softistx/janus` root: a compile-only spec proves they name an instance's own `signIn` and `resetPassword`, so a wrapper or a port is typed without restating the signatures or casting. The password guide now says that `signIn` and `resetPassword` exist on every instance at run time, even when the password method is off, and that the types are what hide them. Fixes #1121.
