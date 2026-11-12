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
- **Moved to `@softistx` on GitHub Packages** (0.37.0) — formerly
  the `@nxgt` scope on npm; same names under the new scope, published privately.

- **Verified sign-up without revealing taken addresses** (0.34.0) —
  `password.requireVerifiedEmail` refuses a correct password on an unverified
  address with `EMAIL_UNVERIFIED`; `signUp.prepare(input)` validates and counts
  in the request and its `send()` answers `created` (verification token, no
  session) or `taken`; `verifyEmail.prepare(email)` counts an anonymous
  resend per address.

- **Account avatars, v0.29.0** — `auth.<type>.avatar.set(user, { id })` and
  `avatar.remove(user)` record which image is an account's, and `user.avatar`
  (`{ id, updatedAt } | null`) reads it back on every adapter. Janus keeps
  only the id your application chose, never the bytes: you store, serve and
  delete the image, `user.avatarChanged` and `user.avatarRemoved` hand you the
  `formerAvatarId` to delete, and the image is read through your own
  authenticated route, never a public URL. The
  [avatars guide](guide/avatars.md) has the upload, remove and proxy routes
  and the rule that an account is visible to the members of an organization it
  belongs to. `@softistx/janus-mongo` needs `syncMongoStores(db)` and
  `@softistx/janus-drizzle` a migration first.

- **Root `verifyEmail.confirm` and `resetPassword.confirm` for instances with
  several user types, v0.28.0** — `auth.verifyEmail.confirm(token)` and
  `auth.resetPassword.confirm(token, password)` confirm a verification or a
  reset link for a page that does not know the user's type, as
  `changeEmail.confirm` does. The root reset checks the password against the
  strictest `minLength` of the types with a password before it spends the
  link, so a refused password never costs it. A type's own `confirm` still
  answers `TOKEN_UNKNOWN`, and spends the token, for another type's link; no
  user type may be named `verifyEmail` or `resetPassword`.
- **`changePassword` counts in the sign-in throttle, v0.27.0** — each call is
  one more password tried at the user's login, in the budget `signIn` counts
  in: past the limit it answers `CREDENTIALS_INVALID` with `reason:
  'throttled'` and `retryAfter`, the right current password included, and a
  change that is written restarts the count.
- **Root `changeEmail.confirm` for instances with several user types, v0.26.0** —
  `auth.changeEmail.confirm(token)` confirms a change of e-mail for a page that
  does not know the user's type: it reads the user the link was issued to and
  confirms as their type does. A type's own `confirm` still answers
  `TOKEN_UNKNOWN`, and spends the token, for another type's link; no user type
  may be named `changeEmail`.
- **Collecting lapsed one-time tokens, v0.25.0** — `collectExpired()` deletes
  lapsed sessions and, through a new optional `TokenStore.deleteExpiredTokens`,
  lapsed one-time tokens too: the sign-in and mail throttles' counts
  included, which a store with no TTL (PostgreSQL) kept for ever, one per
  login tried per window and one per flow per address or user per window.
  The reference store and `@softistx/janus-drizzle` 0.9 implement it; MongoDB and
  Redis expire tokens themselves and do not.
- **Finding a user, or creating them, v0.24.0** —
  `auth.<type>.findOrCreate(key, input)` answers `{ user, created }`: the
  holder of the key — the login on a type with a password, the e-mail on one
  without — or the user `input()` describes, created as `create` creates
  one. `input` runs only on an absence and may refuse before any write; it
  must name the key, or the call is `USER_INVALID`; a lost race is
  answered with the winner, `created: false`. It is the accept step of an
  invitation in one call. Server-side only.
- **`replace()` on permissions, v0.24.0** — `access.replace(object, relation,
  subjects)` makes a list of subjects the only holders of a relation, in one
  write, and answers `{ added, removed }`, the tuples added and the tuples
  removed: the call that keeps a group's members equal to a list the
  application holds, and what `@softistx/janus-telemetry` traces as a `janus.replace`
  span with one audit event per tuple. Concurrent calls on the same
  object and relation are not serialised.
- **Retrying `verifyEmail.proveFirst` once on a version conflict, v0.24.0** — a write
  landing between the read and the proof no longer fails the call: it reads
  the user again and proves under the new version, answers `proved: false`
  when that write proved the e-mail, and keeps `VERSION_CONFLICT` when the
  address changed since the first read, or is not the one the passed `User`
  carries (the proof the caller holds is for the address it read), or when
  the retry conflicts too. Given a `User`, it also compares the address
  that `User` carries with the one it reads, on the first read and on the
  retry: a stale `User` whose address changed is `VERSION_CONFLICT`, with
  nothing proved. Given a bare id, it proves the current address.
- **Changing a user's e-mail, v0.23.0** —
  `auth.<type>.changeEmail.send(user, email)` issues a link for the new
  address, and `changeEmail.confirm(token)` moves the user there, verified,
  keeping the password, the second factor and the sessions. The address is
  validated as `update` does and never checked for a holder at `send`;
  `confirm` answers `LOGIN_TAKEN` with the token spent. Throttled per user
  and per new address; a link lives an hour (`tokens.changeEmail`); a newer
  `send` spends the earlier links, and so does an `update` that moves the
  e-mail, so moving back revives none. `user.emailChanged` carries `formerEmail` so the
  former address can be told. Gate `send` behind a fresh sign-in or a
  step-up. **Breaking for an adapter: `TokenKind` gains `'changeEmail'`**,
  which a `CHECK` or a validator's enum must list — the janus-drizzle 0.8
  migration, the janus-mongo 0.9 sync.
- **Proving an e-mail on the application's own proof, v0.22.0** —
  `auth.<type>.verifyEmail.proveFirst(user)` applies the first proof of an
  e-mail that a sign-in link or code applies — verified, the password and
  the second factor dropped, every session revoked — when the proof is the
  application's, such as an invitation token mailed to the address. An
  e-mail already proved changes nothing; the answer says which,
  `{ user, proved }`. Nothing is counted, sent or issued. An invitation is
  accepted in this order: find or create, `proveFirst`, `setPassword`,
  `signInProven`. Privileged: never with an id a request supplied.
