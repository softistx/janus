---
'@softistx/janus-drizzle': minor
'@softistx/janus-mongo': minor
---

Keep the proof of a phone for a user type signing in with a code sent to its phone (#1063). `@softistx/janus-mongo`'s users store keeps `phoneVerifiedAt` and declares `users.phoneProof: true`; with a phone type, run `syncMongoStores` before deploying, so the validator accepts the field. `@softistx/janus-drizzle` keeps it over `defineJanusTables({ phone: true })`, whose `users` gains the nullable `phone_verified_at` column (a migration: `ALTER TABLE "users" ADD COLUMN "phone_verified_at" timestamp(3) with time zone`); the default tables are unchanged and need no migration.
