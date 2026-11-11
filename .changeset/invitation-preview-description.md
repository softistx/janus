---
"@softistx/janus-graphql": patch
---

The SDL's `needsPassword` description now says it is also `false` for a user type with no password (`graphqls` regenerated). The SDL still issues only single-type configurations until the `type` argument lands (#572).
