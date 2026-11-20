---
"@softistx/janus-graphql": minor
---

graxia moved to the `@softistx` scope: the optional peer is now `@softistx/graxia` `^0.15.0` (was `@graxia/core` `^0.9.0 || … || ^0.14.0`), and `@softistx/janus-graphql/graxia` imports from it. An app on graxia swaps `@graxia/core` for `@softistx/graxia@^0.15.0` and its imports; nothing else changes. Apps still on `@graxia/core` stay on janus-graphql 0.37.
