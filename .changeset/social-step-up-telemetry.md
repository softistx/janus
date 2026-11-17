---
"@softistx/janus-telemetry": patch
---

`traced()` classifies the new `@softistx/janus` code `SOCIAL_STEP_UP_UNMET` (a social flow whose step-up the provider's answer does not prove) as a refusal, not a failure, so the span is not marked as an error. Bump `@softistx/janus` to the release that adds the code.
