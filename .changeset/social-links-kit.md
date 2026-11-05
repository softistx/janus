---
'@softistx/janus-kit': minor
---

Wire the social-login linked-accounts store. The Mongo kit now refuses to start until `syncMongoAdapter(db)` has created the `socialLinks` collection. The PostgreSQL kit wires `social_links` only when `postgres.tables` defines it, and `tables` is now typed as `DrizzleAdapterOptions['tables']`.
