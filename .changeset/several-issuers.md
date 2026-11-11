---
"@softistx/janus-oauth": minor
---

Several issuers in one process: `createOAuthIssuers({ resolve, build, endpoints?, cache? })` keeps one built `OAuthServer` per issuer in an in-process LRU cache (`cache.max`, default 100; `cache.idle`, default `'1h'`), chosen per request. `resolve(request)` answers `{ issuer, version }` or `null` (404) and is cheap; `build(resolved)` runs only on a miss or when `version` changes, once for concurrent misses; failures reject and are not cached. It answers `handle(request)`, `serverFor(request)` and `evict(issuer)`; Client ID Metadata Document fetches share one fetcher across issuers, and `registration.metadataDocuments` also takes a `createClientMetadataFetcher()` you share yourself. `oauthResolvers({ oauth })` takes a function of the GraphQL context as well as a server, to pick the issuer's server per request. Refs #555.
