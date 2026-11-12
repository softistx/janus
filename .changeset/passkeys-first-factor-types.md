---
'@softistx/janus': patch
---

Fix the instance type hiding `passkeys` for a user type with no password login: with `passkeys: { firstFactor: true }`, `auth.passkeys` (`registrationOptions`, `register`, `list`, `rename`, `remove`, `signInOptions`, `signIn`) is now typed whatever the type's login, so a passwordless type no longer needs a cast. The `secondFactor` configuration requirement for passkeys is unchanged.
