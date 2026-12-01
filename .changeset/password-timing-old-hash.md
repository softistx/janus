---
'@softistx/janus': patch
---

Close a timing oracle in password sign-in: a wrong password against a stored hash cheaper than the current cost (another hasher's, or older parameters where `needsRehash` is true; a hasher with no `needsRehash` is trusted as current) now also pays a dummy verify at the current cost, so the failure takes at least as long as an unknown login's. A hash costlier than the current cost still answers slower: a known limit.

Failed sign-ins on such hashes are slower by one current-cost hash. Nothing to adapt; the next successful sign-in rehashes.
