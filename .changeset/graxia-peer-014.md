---
"@softistx/janus-graphql": patch
---

Accept `@graxia/core` 0.14 as the optional peer (`^0.9.0 || ^0.10.0 || ^0.11.0 || ^0.12.0 || ^0.13.0 || ^0.14.0`). `janusGraxia` needs no change: it has no `onParams` header check, so WebSocket operations are unaffected.
