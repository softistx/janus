---
'@softistx/janus': minor
'@softistx/janus-mongo': minor
'@softistx/janus-drizzle': minor
---

Passkeys registered under several rpIds in one instance. `passkeys.legacyRpIds` lists the relying parties of credentials imported from another instance (`{ rpId, origins, relatedOrigins? }`, assertion only); a `PasskeyRecord` may carry `rpId` and `userHandle`, and `passkeys.signInOptions({ rpId })` issues the first-factor challenge for a listed relying party. A legacy credential signs in only on its entry's origins, with its own rpId hash and stored user handle, and is refused for registration, step-up and the second factor, and once its entry is removed. A record without `rpId` behaves as before. `Passkey.rpId` shows on a listed legacy passkey. The Mongo adapter stores the two optional fields; the Drizzle `passkeys` table gains the nullable `rp_id` and `user_handle` columns (apply `alter table passkeys add column rp_id text, add column user_handle text` before deploying).
