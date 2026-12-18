---
'@softistx/janus': minor
'@softistx/janus-mongo': minor
'@softistx/janus-drizzle': minor
---

Search users by a fragment typed anywhere inside their login or name: `auth.list({ search })` and `auth.count({ search })`. The text is folded (accents, case, ligatures) and split into at most 4 words; each word must occur inside a login or the display name, and the words are ANDed in any order (`'lace ada'` finds `Ada Lovelace`, `'artin'` finds `martin@example.test`). Additive: `emailPrefix` and `namePrefix` are unchanged, and all the filters given must hold. It is a scan, not an index range, so it needs no migration or `syncMongoStores` run. A store of your own gains `UserFilter.search` (folded words) and two conformance cases, `users.search` and `users.search.literal`; the core exports `foldSearch`, `searchPattern` and `MAX_SEARCH_WORDS` to help. The memory store, `@softistx/janus-mongo` and `@softistx/janus-drizzle` implement it; upgrade the adapters with the core, since an adapter that ignores `search` lists everyone.
