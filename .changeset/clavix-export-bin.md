---
'@softistx/janus-social': minor
---

Add the `clavix-export` command: it reads a janus Mongo user store and streams the JSON Lines that Clavix's `users:import` reads (id kept when it is a UUID v7, otherwise externalId only; e-mail, verified flag, name, scrypt hash), to a file created with mode 0600, with counts by reason at the end and no hash ever printed. `@softistx/janus-mongo`, `@softistx/mongo` and `mongodb` become optional peers, loaded only by the command. Closes #1140.
