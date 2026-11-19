---
"@softistx/janus-kit": patch
---

`connectKit` passes `@softistx/redis` 0.24's `URI_CONFLICT` refusal (a URL already connected with other options) through unchanged, as it did the earlier `TypeError`, instead of reporting it as "Redis did not answer".
