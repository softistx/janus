# Roadmap

Where `@softistx/janus` is heading. A direction, not a commitment: there are no
dates here, and the version something shipped in is the only number.

## Now

- **API keys** — personal keys acting as their user, accepted only where
  `authenticate(request, { apiKey: true })` asks, shown once, stored as a hash,
  with a required expiry from the allowed lifetimes, created behind a step-up,
  at most `maxActive` per user. A new optional `ApiKeyStore` port: no adapter
  breaks. The port, its in-memory store and its conformance suite are in, and so
  are `apiKeys.create`, `list`, `revoke` and `revokeAll`, and so is accepting a
  key with `authenticate(request, { apiKey: true })`. `@softistx/janus-mongo` has
  the store, `@softistx/janus-hono` accepts keys on chosen routes and
  `@softistx/janus-graphql` puts the key's principal in the context.

## Next

- **API keys in the remaining packages** — a table and migration in
  `@softistx/janus-drizzle`, the store wired by `@softistx/janus-kit`, the
  `user.apiKeyCreated` and `user.apiKeyRevoked` events with their webhooks, and
  the way a request was authenticated (session or key) and the key's id on
  `@softistx/janus-telemetry` spans.

## Later

- **Apple sign-in** — Apple as a fourth provider of social login.

- **Encrypted provider tokens** — keeping the access and refresh tokens a
  provider returns encrypted at rest, for consumers that call the provider's
  API on the user's behalf.

- **A "new API key" e-mail notice** — to the user when a key is created; it
  needs a template in the mail presets.

- **A batch read across types** — `findMany` reads one user type, as `find`
  does. The shared `findUser(id)` has no batch counterpart yet; one on the
  instance, answering a union narrowed by `user.type`, would serve a list that
  mixes types.

- **More official adapters** — the ports are cut where atomicity is not
  required, so users, sessions and permission tuples can each live in the
  database that suits them. MongoDB is the first adapter
  ([`@softistx/janus-mongo`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus-mongo)),
  PostgreSQL and Redis followed
  ([`@softistx/janus-drizzle`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus-drizzle),
  [`@softistx/janus-redis`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus-redis)).

## Not planned

- **`moduleResolution: "nodenext"`** — the package, its sources and its
  emitted declarations import without extensions, and resolve as Bun and every
  bundler do. Rewriting the declarations for `nodenext` was tried and reverted:
  it breaks the same contract one step later. Use `"moduleResolution":
  "bundler"`.
- **A Kratos-shaped surface** — no `identity.traits`, no login derived from a
  schema annotation (Kratos's `identifier`). A user is your schema's fields at the top level,
  and the flows are calls (`signUp`, `signIn`, `authenticate`).
- **`snake_case` keys** — every key, option and record field is `camelCase`,
  and a lint rule holds it. Error codes are `SCREAMING_SNAKE` because they are
  values, not keys.
- **Emitting a Kratos identity schema** — it would bring Ory's `snake_case`
  vocabulary into this package. If it ever exists, it is a separate package
  whose job is to speak that format.
- **A `total` on `CursorPage`** — a count over a cursor-paged collection is a
  second query, stale by the time you read it. `nextCursor` is the loop.
- **Store-assigned or numeric ids** — ids are UUIDv7 minted by the core, so
  they sort in creation order, the cursor is the last id, and an insert is
  idempotent under retry. An adapter cannot reuse an existing numeric key.
- **A required validation library** — schemas are any Standard Schema (Zod 4,
  Valibot, ArkType); none is imposed as a peer.
- **A silent hasher fallback** — a user type with a password and no `hasher`
  is refused at wiring, rather than hashed with something you did not choose.
- **An account lockout** — a login past its attempts waits for the next
  window, and no number of wrong passwords blocks an account for longer:
  a lockout would let anyone lock anyone out.
- **Answering `null` or `false` on an outage** — a store that cannot answer
  throws `STORE_FAILED`, and a permission walk past `maxDepth` throws
  `PERMISSION_DEPTH`. Neither will become a denial: that turns an outage into
  a silent lockout.
- **Zanzibar's infrastructure** — no consistency tokens, no distributed
  cache. The tuples live in your own database, so a read already follows a
  write.
- **Deciding between 404 and 403** — `can()` answers one question; what a
  route reveals about an object it refuses is the application's decision.

## Shipped

The last ten, newest first, each with the version it came in. Everything
before is in the [CHANGELOG](../CHANGELOG.md).

- **An e-mail move that keeps the second factor** — 0.58.0. `update` refuses, with `EMAIL_CHANGE_NEEDS_PROOF` (409), to move the e-mail of a user who holds a second factor or a passkey, since the new address's first proof would drop them; `changeEmail` proves the new address and keeps them. Clearing an optional e-mail stays allowed, and `passkeys.register` withdraws a passkey whose e-mail stopped being proved while it was registered.
- **Verification links bound to their user, and factors only on a proved e-mail** — 0.57.0. `verifyEmail.confirm(token, { user })` confirms a link only for the account it was issued to: another user's token is `TOKEN_UNKNOWN`, unspent, and `TokenStore.consumeToken` takes the `userId` into its atomic spend. `secondFactor.enroll`/`activate` and passkey registration refuse with `EMAIL_UNVERIFIED` while the e-mail is unproved, so a factor is never wiped by the first proof.
- **A switch for sign-in links** — 0.56.0. `janus({ magicLink: { enabled: false } })` turns magic-link sign-in off: `request`, `prepare` and `confirm` refuse with `MAGIC_LINK_DISABLED` (404) before any store access, and `auth.magicLink.enabled` lets a UI hide the button. On by default, so nothing changes for current consumers. [#684](https://github.com/softistx/nxgt-janus/issues/684)
- **`*.localhost` passkey origins in development** — 0.55.0. Passkey origins accept `http://<name>.localhost` on any port (for example `http://tenant.app.localhost:3000`, with that host or a parent as `rpId`) beside `http://localhost` and `http://127.0.0.1`, so a multi-tenant dev setup keeps passkeys on. Any other `http` host is still refused.
- **Passkeys alone, and loopback origins in development** — 0.54.0. With `passkeys: { firstFactor: true }`, `secondFactor` and its sealing keys are optional: they are needed only for a TOTP, and `auth.passkeys` is typed without them. Passkey origins accept `http://127.0.0.1` on any port beside `http://localhost`; any other `http` host is still refused.
- **Passwordless sign-in with a passkey** — 0.53.0. With `passkeys: { firstFactor: true }`, `passkeys.signInOptions()` and `passkeys.signIn(challenge, response)` open a session from a discoverable passkey alone, with no password and no TOTP code; registration no longer needs an active TOTP, and disabling TOTP keeps the passkeys. Off by default.
- **Importing invitation history** — 0.50.0. `auth.invitations.importHistory(records, { dryRun })` copies an older system's accepted, revoked and lapsed pending invitations in as history, with no event, mail or code: idempotent by `(scope, key)`, reported per record, at most 1000 per call. See [Migrating invitations](guide/migrating-invitations.md).
- **Invitations** — 0.43.0. Invite somebody into an organization with `janus({ invitations })`: `issue` answers a one-time code, `resend` gives a new one, `revoke` takes the invitation back, `list` pages a scope's invitations, `preview` shows an invitation without spending it, and `accept` makes the invitee a user with a proved e-mail and a chosen password, adds them through your `onAccepted` and signs them in (an account that already exists is sent to sign in). An optional `InvitationStore` port with an in-memory store and its conformance suite; one pending invitation per scope and address; a limit per scope; `invitation.*` events that never carry the address or the code; `INVITATION_INVALID`, `INVITATION_LIMIT`, `INVITATION_NOT_PENDING` and `PASSWORD_REQUIRED`. From 0.47, `revoke` and `resend` take an optional `by`; the invitation and the `invitation.revoked` / `invitation.resent` events carry it. From 0.45, an invitation carries an opaque `ref` to your own record, and `list` and `count` filter on role and ref (`order: 'desc'` for newest first). Stores come from `@softistx/janus-mongo` and `@softistx/janus-drizzle`; `@softistx/janus-mail` has the invitation e-mail. [Guide](guide/invitations.md) From 0.47, invitations for several user types, and user types with no password.
- **Passkeys as a second factor** — 0.42.0. A user with TOTP active can register passkeys, name, list and remove them, and answer a sign-in or a step-up with one instead of a code, through `passkeys: { rpId, rpName, origins, verifier }`, the optional `passkeys` store slot (in `createMemoryStores()`, with conformance cases) and the `PasskeyVerifier` port that `@softistx/janus-passkeys` implements. A counter that goes backwards refuses the passkey and raises `user.passkeyCloneSuspected`. Attestation is `none`.
- **Social login** — 0.38.0. Sign in, sign up and link accounts through an external provider with `auth.social` (`start`, `link`, `complete`, `unlink`, `list`), the `SocialProvider` seam, the optional `socialLinks` slot (in `createMemoryStores()`, with conformance cases), nine error codes and the `user.socialLinked` and `user.socialUnlinked` events. A provider account links to an existing user automatically only when both e-mails are verified, and unlinking the last sign-in method is refused. Providers come from `@softistx/janus-social`. [#359](https://github.com/softistx/nxgt-janus/issues/359)
