---
"@softistx/janus-mail": minor
---

The per-send `{ preheader }` is now rendered by `@softistx/mail-presets` 1.8.0 (a run-time `preheader` variable) instead of a rewrite of the rendered e-mail. The peer floor rises to `@softistx/mail` 1.5.0 (manifest format 2): consumers need `@softistx/mail` 1.5.0 or later (peer `>=1.5.0 <2`). The send that threw "the e-mail holds no hidden preheader to replace" no longer exists.
