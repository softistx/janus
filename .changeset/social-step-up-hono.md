---
"@softistx/janus-hono": patch
---

`socialRoutes()` treats `SOCIAL_STEP_UP_UNMET` (new in `@softistx/janus`, for a social flow started with `stepUp` that the provider's answer does not prove) as the visitor's refusal: the callback redirects to the flow's `returnTo` with `?socialError=SOCIAL_STEP_UP_UNMET` and clears the flow cookie, instead of throwing to `app.onError`. Bump `@softistx/janus` to the release that adds the code.
