---
'@softistx/janus': minor
---

Add `parseSealingKeys(list, options?)`: reads the `"id:key,id:key"` form a key list takes in one environment variable into the `keys` of `secondFactor` (first seals, all open), refusing an empty list, a malformed entry, a duplicate id, a key that is not 32 bytes and, with `refuse`, a named development key. `janus()`: key-list errors no longer echo an id that looks like key material.
