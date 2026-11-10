---
"@softistx/janus-graphql": patch
---

Security fix: a response that answers a single-use challenge or flow is no longer cacheable. `socialSignInStart` and `linkSocial` (`flow`), a `SocialSecondFactor` answer and `passkeyRegistrationOptions` and `requestStepUp` (`challenge`) now send `Cache-Control: no-store` (through `useJanus()`'s `onResponse`, over HTTP). `secondFactorChallengeOut(result, request?)` takes the request and does the same for your own sign-in's `JanusSecondFactorChallenge`: pass `ctx.request`.
