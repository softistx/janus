---
'@softistx/janus-graphql': minor
---

`socialResolvers({ auth, answerToken: true })` answers the session token in the new `SocialSignedIn.token` field and sets no session cookie, for a backend-for-frontend that keeps the token in its own cookie and forwards it as `Authorization: Bearer`. Off by default: the cookie is set as before and `token` is `null`.
