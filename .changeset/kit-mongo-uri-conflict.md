---
"@softistx/janus-kit": patch
---

`connectKit` passes `@softistx/mongo` 0.30's `UriConflictError` (`URI_CONFLICT`, a URL already connected with other options) through unchanged, as it did the earlier `TypeError`, instead of reporting it as "MongoDB did not answer".
