---
'@softistx/janus-graphql': minor
---

Add the opt-in social sign-in SDL: `janusSocialTypeDefs` (`graphql/janus-social.graphqls`) and `socialResolvers({ auth, type? })`, with `socialSignInStart` (answers `{ url, flow, expiresAt }`; the BFF keeps `flow` in its own cookie), `socialSignInComplete(callbackUrl, flow)` (a `SocialSignInResult` union; a sign-in sets the session cookie through `useJanus()`'s `onResponse`), `linkSocial` and `unlinkSocial` (`@authenticated @fresh`) and a `socialLinks` query. A refusal of a social flow carries `returnTo` and `flowSpent` in its `extensions`; `PROVIDER_ERROR` is 502.
