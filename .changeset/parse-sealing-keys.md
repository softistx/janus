---
'@softistx/janus': minor
---

Add `parseSealingKeys(list, options?)`: reads the `"id:key,id:key"` form a key list takes in one environment variable into the `keys` of `secondFactor`, the first sealing and every one opening. It refuses an empty list, a malformed entry, a duplicate id and a key that is not 32 bytes, with a `TypeError` that never echoes a key, and `{ refuse: ['dev'] }` refuses a named development key.
