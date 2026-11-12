---
'@softistx/janus': minor
---

Add `createJanusIssuers({ resolve, build, cache?, clock? })`, a bounded per-issuer cache of `janus()` instances for an application that serves several tenants: `forRequest(request)` resolves the issuer, builds its instance once (concurrent first requests share the build), rebuilds it when `resolve` answers a new `version`, evicts the least recently used past `cache.max` or idle past `cache.idle`, and answers `null` for an unknown issuer; `evict(issuer)` drops one. It is the counterpart of `createOAuthIssuers` in `@softistx/janus-oauth`. `janus()` itself does not change.
