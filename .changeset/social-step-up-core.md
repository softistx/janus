---
"@softistx/janus": minor
---

Per-request step-up for social sign-in: `social.start` and `social.link` take `stepUp: { acrValues?, maxAge? }` to ask the provider for a stronger or more recent sign-in on that one flow (`acr_values`, `max_age`), and `social.complete` proves it before anyone is signed in or linked.

- **Ask.** `stepUp: { acrValues: ['urn:example:mfa'], maxAge: 300 }`: `acrValues` 1 to 10 visible-ASCII values, `maxAge` whole seconds from 0 to 2 592 000, at least one of the two. A malformed request is a `TypeError` from `start`.
- **Providers opt in.** `SocialProvider.supportsStepUp?: boolean`; without it `start` throws a `TypeError` before any token, since a provider that ignores `acr_values` would look as if it had stepped up. A provider that opts in receives `flow.stepUp` (`SocialStepUpRequest | null`, `{ acrValues, maxAge }` with `null` for a part not asked) on `authorizationUrl` and `exchange`, and reports `acr?: string` and `authTime?: Date` on the `SocialIdentity` it answers.
- **The core checks.** After `exchange`, the identity's `acr` must be one of `acrValues` and its `authTime` within `maxAge` of the core's clock, with 60 s of tolerance each way (`maxAge: 0` means "within about a minute"). A missing `acr` or `authTime` counts as unmet. A flow that does not hold up is the new `SocialError` code `SOCIAL_STEP_UP_UNMET` (403, `reason: 'acr' | 'authTime'` for logs only), the flow spent. `@softistx/janus-hono`'s callback redirects it with `?socialError=SOCIAL_STEP_UP_UNMET`.
- **Bound into the flow.** The request travels in the flow cookie (six parts when set, the four it always had when not) and in the stored binding, so editing or removing it is `FLOW_MISMATCH`. A flow without `stepUp` keeps a byte-identical cookie and binding; a flow in flight across a deploy is unaffected, and an older instance reading a six-part cookie answers `FLOW_MISMATCH`.
- **Echoed.** `social.complete` answers `stepUp: SocialStepUpProof | null` (`{ acrValues, maxAge, acr, authTime }`) on `signedIn`, `secondFactor` and `linked`; on `secondFactor` it is not asked again at `confirm`. New exports: `SocialStepUp`, `SocialStepUpProof`, `SocialStepUpRequest`.

**Trap: check `result.stepUp`.** A plain flow and a flow started with `stepUp` complete at the same callback, so a visitor can swap a plain flow cookie into it; it is genuine and signs in with `stepUp: null`. When a sensitive action follows the callback, allow it only when `result.stepUp !== null`.

Types only for existing code: `SocialCompleted` gains `stepUp` (always present, `null` for a plain flow), `SocialProvider` gains an optional member and a `stepUp` field on the two calls it receives (a provider written against the old shape still compiles, since a method may take fewer fields, and is simply not asked for a step-up). `@softistx/janus-social` supports it from its own next release.
