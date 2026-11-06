---
'@softistx/janus-kit': patch
'@softistx/janus-graphql': patch
'@softistx/janus-oauth': patch
---

GitHub Packages drops `peerDependenciesMeta`, so Bun installs the optional peers as required; document the `bun install --omit=peer` workaround. Fixes #389.
