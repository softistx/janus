---
'@softistx/janus-graphql': minor
---

First-factor passkey sign-in, and an auth instance chosen per request. The opt-in SDL `janusPasskeySignInTypeDefs` (also `graphql/janus-passkey-sign-in.graphqls`) adds `Query.passkeySignInOptions` and `Mutation.passkeySignIn`, and `passkeyResolvers({ auth, firstFactor: true })` resolves them over `auth.passkeys.signInOptions()` and `auth.passkeys.signIn()` (`janus({ passkeys: { firstFactor: true } })`): the session cookie, `answerToken`, `device` and the error mapping are those of `confirmSecondFactorPasskey`. `passkeyResolvers({ auth })` also takes a function of the GraphQL context answering the `janus()` instance that serves the request, as `useJanus({ auth })` does, so a multi-tenant server serves every passkey field from one schema; the fixed-instance form is unchanged. New types `PasskeyAuthSource`, `PasskeyFirstFactorTypeApi` and `PasskeyFirstFactorSurface`.
