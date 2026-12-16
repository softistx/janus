# Roadmap

Where `@softistx/janus-graphql` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

Nothing yet.

## Next

Nothing yet.

## Later

- **Anonymous graphql-ws connections** — `janusConnection({ anonymous:
  true })`, accepting a connection with no credential so its public fields
  answer and its guarded ones deny, as over HTTP.
- **Re-authenticating a subscription on each event** — an opt-in for
  streams that must end the moment their session is revoked, at the cost
  of a sessions-store read per event.

## Not planned

- **Filtering a list by permission** — no directive drops the items of a list
  the user may not see. Loading every item and checking each is a query that
  grows with the table; ask the question the other way round with
  `access.list()`, which answers the ids the user holds a permission on, and
  load only those.
- **Introspection control and rate limiting** — neither is about who the user
  is. Envelop and Yoga have plugins for both; this package stays out of their
  way.
- **Error classes of its own** — a denial is a `GraphQLError`, and anything
  else is `@softistx/janus`'s, which is why `@softistx/janus` is a required peer and
  never a dependency.
- **`moduleResolution: "nodenext"`** — like `@softistx/janus`, the package
  imports without extensions. Use `"moduleResolution": "bundler"`.

## Shipped

Newest first; from the first release on, the package's CHANGELOG holds every one.

- **A guard on `confirmSecondFactor` and `recoverSecondFactor`** — 0.39.0. `secondFactorResolvers({ signInGuard })` refuses a second-factor sign-in by policy before the code is spent and before the session, its cookie and the device-trust token exist, as `passkeyResolvers({ signInGuard })` does for a passkey; that option now also guards `confirmSecondFactorPasskey`. [#1182](https://github.com/softistx/janus/issues/1182)
- **graxia entry point** — 0.36.0. `@softistx/janus-graphql/graxia` serves a `@softistx/graxia` server (what `@alxia/graphql` 0.17 runs on; from 0.38.0 the peer is `@softistx/graxia`, graxia's scope move): `janusGraxia()` puts `ctx.janus` on the context and renews the session cookie, `guardGraxiaSchema()` applies the directives, and `janusGraxiaMaskError()` is the `maskError` with `janusMaskError()`'s behaviour. [#1000](https://github.com/softistx/janus/issues/1000)
- **Per-connection callbacks on `socialSignInComplete`** — 0.35.0. `socialResolvers({ bindCallback })` binds the callback to the connection whose URL received it (`connections.callback(id, callback)`), so a connection with a per-connection `redirectUri` completes through the resolver. [#987](https://github.com/softistx/janus/issues/987)
- **`replaced` on `SocialSignedIn`** — 0.34.0. `replaced: Boolean!` says the sign-in took over an unverified account that held the e-mail (the core's `social.unverifiedHolder`), for the audit trail.
- **A guard on `passkeySignIn`** — 0.31.0. `passkeyResolvers({ signInGuard })` refuses a passkey sign-in by policy before the session and its cookie exist.
- **Second factor, per-request auth** — 0.30.0. `secondFactorResolvers({ auth })` and `secondFactorViewerFields({ auth })` accept a function of the context answering the instance that serves the request (`SecondFactorAuthSource`), as `passkeyResolvers()` and `socialResolvers()` do; no instance is `UNAUTHENTICATED`. [#914](https://github.com/softistx/janus/issues/914)
- **Bound API key pages in one core call** — 0.28.0. `apiKeys(boundTo:)` and `revokeApiKey` use the core's `apiKeys.list(user, { bound })` and `apiKeys.get(id)` instead of reading the key history; an `auth` given to `apiKeysResolvers` needs `apiKeys.get`. [#736](https://github.com/softistx/janus/issues/736)
- **API keys over GraphQL** — 0.27.0. The opt-in SDL `apiKeysTypeDefs` and `apiKeysResolvers({ auth, lifetimes, authorize: { create, list, revoke }, bound? })`: list a user's own keys or every key bound to an object, create one (the secret answered once, behind the step-up) and revoke one. Who may do what is `authorize`; `bound` names the object a key acts in, a workspace say. Needs `@softistx/janus` with bound API keys. [#732](https://github.com/softistx/janus/issues/732)
- **Social sign-in, per-request auth** — 0.26.0. `socialResolvers({ auth })` accepts a function of the context answering the instance that serves the request (`SocialAuthSource`), as `passkeyResolvers()` does; no instance, or one with no `social`, is `UNAUTHENTICATED`. [#713](https://github.com/softistx/janus/issues/713)
- **Passkey as the first factor, per-request auth** — 0.24.0. The opt-in SDL `janusPasskeySignInTypeDefs` and `passkeyResolvers({ auth, firstFactor: true })` sign a visitor in with a passkey alone (`passkeySignInOptions`, `passkeySignIn`); `passkeyResolvers({ auth })` accepts a function of the context answering the instance that serves the request. [#667](https://github.com/softistx/janus/issues/667)
- **One server, several issuers** — 0.23.0. `useJanus({ auth })` and `janusConnection({ auth })` accept a function of the request's context answering the `janus()` instance that serves it, beside a fixed instance; `useJanus({ types })` names the user types the directives may use meanwhile. [#651](https://github.com/softistx/janus/issues/651)
- **Invitation ref, type, order and count** — 0.18.0. `JanusInvitation` answers `ref` and `type`, `issueInvitation` takes both, `invitations` filters by `role` and `ref` and orders with `JanusInvitationOrder`, and `JanusInvitationPage.totalCount` counts the matches when selected. [#572](https://github.com/softistx/janus/issues/572)
- **Who revoked, who resent** — 0.17.0. `JanusInvitation` gains nullable `revokedBy` and `resentBy`, and `resendInvitation` and `revokeInvitation` pass the signed-in user as `by`. [#566](https://github.com/softistx/janus/issues/566)
- **Invitation read by id** — 0.17.0. `resendInvitation` and `revokeInvitation` read the stored invitation with the core's `invitations.get({ id, scope })` instead of paging the scope's list. [#577](https://github.com/softistx/janus/issues/577)
- **Invitations** — 0.15.0. The opt-in SDL `janusInvitationTypeDefs` and `invitationResolvers({ auth, authorize })`: list, issue, resend and revoke a scope's invitations, preview a code, and accept it — a new invitee is signed in. Who may invite is `authorize`; where the code goes is `sendInvitation` or `answerCode`. [#547](https://github.com/softistx/janus/issues/547)
- **Second factor (TOTP)** — 0.14.0. The opt-in SDL `janusSecondFactorTypeDefs` and `secondFactorResolvers({ auth })`: the sign-in challenge, confirm and recover, enroll, activate, regenerate the recovery codes, disable, `Viewer.secondFactor`, and the step-up with `sessionConfirmedUntil`. The freshness window, a guard before each write and the step-up mail are options. [#517](https://github.com/softistx/janus/issues/517)
- **Passkeys** — 0.13.0. The opt-in SDL `janusPasskeyTypeDefs` and `passkeyResolvers({ auth })`: register, list, rename and remove passkeys, and answer a sign-in's second factor and a step-up with one.
- **Device cookie helpers** (0.12.0) — `deviceOf(ctx.request)` and `sendDevice(ctx.request, token)` read and set the `janus-device` cookie of a sign-in mutation, with the names, defaults and options of `@softistx/janus-hono`, and no cookie plugin to install. HTTP through Yoga only: nothing is sent over graphql-ws (they throw over graphql-ws). [#410](https://github.com/softistx/janus/issues/410)
- **Social login** — 0.10.0. The opt-in SDL `janusSocialTypeDefs` and `socialResolvers({ auth })`: start a provider sign-in, complete it from the callback URL, and list, link or unlink accounts. A provider failure answers a fixed "Bad gateway" message. [#359](https://github.com/softistx/janus/issues/359)
- **Moved to `@softistx` on GitHub Packages** (0.9.0) — formerly
  the `@nxgt` scope on npm; same names under the new scope.

- **Account avatars, v0.7.0.** An opt-in `JanusAvatar` type
  (`janusAvatarTypeDefs`, also `graphql/janus-avatar.graphqls`) for the
  avatar `@softistx/janus` 0.29.0 records: `toJanusAvatar(user)` is the parent of
  an `avatar: JanusAvatar` field of yours, and `avatarResolvers({ url })`
  answers `updatedAt` as an ISO-8601 string and `url(size:)` as the path of
  your own authenticated route — never a public URL. A `size` below 1 is
  `BAD_USER_INPUT`, 400. Guard the field with `@permission` or `can()`.

- **A throttled e-mail request's `retryAfter`, v0.6.0.**
  `janusGraphQLError()` answers `@softistx/janus`'s `MAIL_THROTTLED` with 429,
  `retryAfter` in `extensions`, a `Retry-After` header in
  `extensions.http.headers` and the message `Too many requests, retry later`.
  Needs `@softistx/janus` 0.18.0.

- **A throttled sign-in's `retryAfter`, v0.5.0.** `janusGraphQLError()`
  answers `@softistx/janus`'s throttled `CREDENTIALS_INVALID` with `retryAfter`
  in `extensions` and a `Retry-After` header in `extensions.http.headers`,
  which Yoga answers with. Needs `@softistx/janus` 0.14.0.

- **The renewed session cookie, and `report` for every outage, v0.4.0.**
  Under Yoga, `useJanus()` sends a session `authenticate` renewed back as
  `Set-Cookie`, so a browser keeps the new expiry without an HTTP route of
  its own — only to a request that presented the session cookie, never to a
  bearer token or `X-Session-Token`, and never when nothing authenticated.
  `janusMaskError({ report, fallback })` hands every `JanusError` answered
  5xx to your logger, once, including the outages a directive or a helper
  answers 503 on its own; a `report` that throws never changes the answer.
  `janusMaskError(fallback)` still works.

- **Subscriptions over graphql-ws, `janusConnection()`, v0.3.0.** The same
  `@authenticated`, `@fresh` and `@permission` on subscriptions served over
  a WebSocket with graphql-ws: `onConnect` for its `useServer()`
  authenticates the connection from `connectionParams.authorization` — else
  from the upgrade request's headers and the browser's session cookie —
  and refuses it `4403`, or rejects on an outage, closed `4500`. Each
  operation's `ctx.janus` is built by `useJanus()` from that credential, in
  Yoga's recommended setup, and authenticated again when it subscribes, so
  a session revoked since the connection opened is refused at the next
  subscribe. `context` for a server without Yoga, `upgrade` for Bun.
  `graphql-ws` is an optional peer, `^6.0.0`, whose floor runs in CI.

- **`@fresh(maxAge)` and `requireFresh()`, v0.2.0.** A field, a type or an
  interface only a session that proved who it is less than `maxAge` seconds
  ago may resolve — signed in, or confirmed since by `auth.stepUp.confirm`:
  a new e-mail or a payment method, asked again of a session that is days
  old. An older session is `STEP_UP_REQUIRED`, 403, which tells the client
  to ask for a step-up; checked after `@authenticated` and before any
  `@permission`, and for a subscription when it subscribes.
  `requireFresh(ctx, '10m')` is the same check in a resolver, and
  `useJanus({ clock })` the clock both read. `@softistx/janus` 0.12's
  `assertFresh` is the check.

- **The first release, v0.1.0.** GraphQL for `@softistx/janus`, as an envelop
  plugin: `useJanus()` with a lazy `ctx.janus`, authenticated only when a
  field asks; `@authenticated` on fields, types and interfaces, for any user
  or some user types; `@permission(name, type, id, onDeny)`, reading the id
  from `args.<path>` or `parent.<path>`, loading an object by id through
  `loaders` and a condition's `ctx` through `conditions`, one check per
  question per request, and a denial answered `NOT_FOUND` unless
  `onDeny: FORBIDDEN`; `requireUser()` and `can()` for a resolver;
  `janusMaskError()`, an outage as 503; and the SDL as `janusTypeDefs` and
  `graphql/janus.graphqls`. What no request could pass is refused at
  start-up, naming the field. The specs and the typecheck also run on the
  peer floors — `graphql` 16.9.0, `@graphql-tools/utils` 10.0.0 and
  `@envelop/core` 5.0.0 — in CI.
