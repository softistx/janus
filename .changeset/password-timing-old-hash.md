---
'@softistx/janus': patch
---

Close a timing oracle in password sign-in: a wrong password against a stored hash cheaper than the current cost (another hasher's, older parameters where `needsRehash` is true, or a hasher with no `needsRehash`) now also pays a dummy verify at the current cost, so the failure takes at least as long as an unknown login's.
