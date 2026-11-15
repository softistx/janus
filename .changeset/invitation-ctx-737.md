---
'@softistx/janus-graphql': patch
---

`invitationResolvers()` declares `authorize`, `sendInvitation` and `describeScope` as methods, as the API key resolvers do, so a hook may type `ctx` as the application's context (`YogaInitialContext & JanusContext<typeof auth, typeof access>`) and call `can(ctx, 'invite', …)` under `strictFunctionTypes`. The README, the invitations guide and the troubleshooting examples type `ctx`. Fixes #737
