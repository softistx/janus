---
'@softistx/janus': patch
---

Internal file split of the social types (`SocialLink` and `SocialFlowStart` move to their own file, still exported from the same places); no API change. A `SOCIAL_STEP_UP_UNMET` a provider throws at `social.complete` now carries the flow's `provider`, `returnTo` and `flowSpent: true`, as a `PROVIDER_ERROR` does.
