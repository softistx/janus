# @softistx/janus-graphql — documentation

The [README](../README.md) shows the whole wiring in one example; these pages
give the detail.

| Page | Read it when |
| --- | --- |
| [Directives](guide/directives.md) | You are guarding fields, types or interfaces with `@authenticated`, `@fresh` or `@permission`: where the id is read, loaders and conditions, lists, the order, the denials, one check per question, and what is refused at start-up |
| [The step-up over GraphQL](guide/step-up.md) | A mutation must run only on a session that proved who it is recently: `@fresh`, `STEP_UP_REQUIRED`, `stepUp.request` and `confirm` as mutations, `requireFresh()`, subscriptions, and testing with a clock |
| [Subscriptions over graphql-ws](guide/subscriptions.md) | You serve subscriptions over a WebSocket: `janusConnection()`, the cookie or `connectionParams`, the close codes, a session revoked mid-stream, Bun, and a server without Yoga |
| [graxia](guide/graxia.md) | Your server is built on `@softistx/graxia` (`@alxia/graphql` 0.17) instead of Yoga: `janusGraxia()`, `guardGraxiaSchema()`, `janusGraxiaMaskError()`, the renewed cookie, the refusal to start over an unguarded schema, and stacking another guard |
| [The context](guide/context.md) | You are reading the user in a resolver, narrowing it to a user type, checking a permission or freshness yourself with `requireUser()`, `requireFresh()` and `can()`, wondering when the renewed session cookie is sent, passing the device cookie from a sign-in mutation, accepting API keys with `useJanus({ apiKey: true })`, or serving several issuers from one server with `auth: (ctx) => instance` |
| [Errors](guide/errors.md) | You want to know what a client receives for a denial or an outage, what the status of the response is, how `janusMaskError()` fits Yoga's masking, how `report` logs every outage, how `mapCode` puts your own codes on the answers, and `janusErrorOf` |
| [Telemetry](guide/telemetry.md) | You want a span per authentication and per permission check, with `@softistx/janus-telemetry` |
| [Account avatars](guide/avatars.md) | Accounts have an avatar: `JanusAvatar`, `toJanusAvatar()`, `avatarResolvers({ url })`, the `url(size:)` that points at your own authenticated route, and guarding the field |
| [Social sign-in](guide/social.md) | Users sign in, sign up or link accounts with a provider: `janusSocialTypeDefs`, `socialResolvers()`, the flow the BFF keeps, the session cookie of a completed sign-in, an auth instance per request, and the errors with `returnTo` and `flowSpent` |
| [Passkeys](guide/passkeys.md) | Users hold passkeys as a second factor: `janusPasskeyTypeDefs`, `passkeyResolvers()`, the browser's JSON as strings, `confirmSecondFactorPasskey` and its cookies, passkey as the first factor (`janusPasskeySignInTypeDefs`, `firstFactor: true`), an auth instance chosen per request, the step-up, and the errors |
| [Second factor (TOTP)](guide/second-factor.md) | Users hold an authenticator app: `janusSecondFactorTypeDefs`, `secondFactorResolvers()`, the sign-in challenge, `confirmSecondFactor` and `recoverSecondFactor`, enroll, activate, regenerate and disable, `Viewer.secondFactor`, an auth instance chosen per request, the step-up and the policy hooks |
| [Invitations](guide/invitations.md) | People are invited into a scope: `janusInvitationTypeDefs`, `invitationResolvers()`, `authorize` as the only guard, where the code goes (`sendInvitation`, `answerCode`), the preview and the accept that signs a new invitee in, and the errors |
| [API keys](guide/api-keys.md) | Users hold personal API keys, maybe bound to a workspace: `apiKeysTypeDefs`, `apiKeysResolvers()`, the lifetimes, `authorize` and `bound` as the guards, the secret answered once, the step-up and the verified e-mail, paging, the limits, and the errors |
| [Federation](guide/federation.md) | The server is a subgraph: where the directives are checked, what the router must forward, and `@composeDirective` |
| [Troubleshooting](troubleshooting.md) | A query answers something you did not expect, the server refuses to start, or the compiler refuses a resolver |
| [Roadmap](roadmap.md) | You want to know what is coming — anonymous graphql-ws connections — and what is deliberately not planned |

The words — user, user type, session, subject, permission, failure, denial —
are [`@softistx/janus`'s vocabulary](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/vocabulary.md),
and mean the same here.
