---
"@softistx/janus-social": minor
---

`clavix-export` counts the exported users who hold an active second factor (a confirmed TOTP) and prints "N with a second factor (they enrol again in Clavix; require it on the tenant first)". The new `--mfa-report <file>` option writes their `externalId`s, one a line (mode 0600, never over a file, no secret). Clavix's `users:import` cannot carry a factor over, so those users sign in with a password alone until they enrol again, unless the tenant requires a second factor.
