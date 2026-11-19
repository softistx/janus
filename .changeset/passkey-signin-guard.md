---
'@softistx/janus': minor
'@softistx/janus-graphql': minor
---

feat: refuse a passkey sign-in by policy before any session exists. `auth.passkeys.signIn(challenge, response, { guard })` runs `guard(user)` once the assertion verified, before the passkey's use is recorded and before the session opens; `passkeyResolvers({ firstFactor: true, signInGuard })` exposes it as `signInGuard(user, ctx)` on `passkeySignIn`, so no session or cookie is created for a refused user. `@softistx/janus-graphql` now needs the `@softistx/janus` release that holds the option.
