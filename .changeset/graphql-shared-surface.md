---
'@softistx/janus-graphql': patch
---

Internal: the passkey, social and second-factor resolvers share one copy of `requestOf`, `apiOf` and the sign-in answer. No API change; every error message is as it was.
