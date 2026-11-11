---
'@softistx/janus-oauth-mongo': minor
---

`createMongoSigningKeys` implements `findCurrentKey(now)`: one `findOne` on the `current` key (the `partition, status` index), decrypting that record only, so a corrupt or foreign-sealed `next` or `retired` key no longer stops signing. Needs the `@softistx/janus-oauth` release with `findCurrentKey`. Refs #631.
