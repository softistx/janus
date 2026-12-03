---
'@softistx/janus-social': minor
---

`clavix-export` now exports the argon2 (id and i, `v=19`, `m` up to 65536, `t` 1-4, `p` 1-4) and bcrypt (`$2a$`, `$2b$`, `$2y$`, cost 4-11) hashes Clavix accepts, beside scrypt, taken as they are. A hash outside those bounds is still exported without a password and counted; the summary now says "hash(es) not importable, exported without a password". New exports: `isArgon2Hash`, `isBcryptHash`, `isImportableHash`.
