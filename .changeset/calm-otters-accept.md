---
'@softistx/janus-mongo': minor
'@softistx/janus-oauth-mongo': minor
'@softistx/janus-social': minor
'@softistx/janus-kit': minor
---

Accept the MongoDB Node driver 8: the `mongodb` peer is now `>=7.0.0 <9`.
Driver 7 keeps working.

Driver 8 needs `@softistx/mongo` 0.36.0 or later, the first version that accepts
it, and Node 22.24 or later. Two things change for your own code on driver 8:
`bson` 7 values are rejected with `BSONVersionError`, so import `ObjectId` and
the like from `mongodb`; and `createIndexes` sends every index option to the
server, so a misspelt one in your own `defineCollection` indexes, ignored
before, is now refused.
