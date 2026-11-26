# Roadmap

Where `@softistx/janus` is heading. A direction, not a commitment: there are no
dates here, and the version something shipped in is the only number.

## Now

- **Editing and replacing a service key** — `apiKeys.updateOwned` changes a service key's name, scopes and details; `apiKeys.rotateOwned` issues its replacement (optionally with new settings in the same call) and lets the old token live for a grace period, through the optional `updateApiKey` store capability (memory, MongoDB, Drizzle; a new nullable `replaced_by` column on Drizzle). User keys are next. [#1070](https://github.com/softistx/janus/issues/1070)

- **Change-of-e-mail links bound to their user** — `changeEmail.confirm(token, { user })`, on each type and at the root, confirms a link only for the account it was issued to, as `verifyEmail.confirm` does: another user's token is `TOKEN_UNKNOWN`, unspent, and nothing is written. Without the option it behaves as before. [#1054](https://github.com/softistx/janus/issues/1054)

- **Re-reading a challenge's passkey options** — `secondFactor.passkeyOptions(challenge)` rebuilds the `passkeyOptions` `signIn` answered from the challenge alone, counting no attempt and spending nothing, through the optional `TokenStore.findToken` (memory, MongoDB, Drizzle and Redis stores), so a front end that keeps the challenge in a cookie need not keep the options there. [#994](https://github.com/softistx/janus/issues/994)

- **API keys in the remaining packages** — a table and migration in
  `@softistx/janus-drizzle`, the store wired by `@softistx/janus-kit`, the
  `user.apiKeyCreated` and `user.apiKeyRevoked` events with their webhooks, and
  the way a request was authenticated (session or key) and the key's id on
  `@softistx/janus-telemetry` spans. The events, the Drizzle table and store
  (`createDrizzleApiKeys`), the kit's `apiKeys: true` option and the telemetry
  flow are all in: complete once the effort lands in `develop`.

## Next

- **Proving a phone from the account** — a session-bound proof of a number (`changePhone`, as `changeEmail` is for an e-mail): a code sent to a new or unproved number, confirmed by the signed-in user, so an account whose e-mail is proved, or that holds a second factor, can have a proved phone. Until then `phoneCode.confirm` refuses such a proof with `PHONE_CHANGE_NEEDS_PROOF`. [#1063](https://github.com/softistx/janus/issues/1063)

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
  ([`@softistx/janus-mongo`](https://github.com/softistx/janus/tree/develop/packages/janus-mongo)),
  PostgreSQL and Redis followed
  ([`@softistx/janus-drizzle`](https://github.com/softistx/janus/tree/develop/packages/janus-drizzle),
  [`@softistx/janus-redis`](https://github.com/softistx/janus/tree/develop/packages/janus-redis)).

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
- **Parsing national phone numbers** — `phoneCode` reads E.164 only (separators stripped, a leading `00` read as `+`). Which country a `06…` belongs to is the application's to know, and a guess would send a code to the wrong person.
- **Sending the SMS** — `janus` issues and checks a phone code, as it does the e-mailed one; the application sends it, over its own provider and its own rate limits.
- **Deciding between 404 and 403** — `can()` answers one question; what a
  route reveals about an object it refuses is the application's decision.

## Shipped

The last ten, newest first, each with the version it came in. Everything
before is in the [CHANGELOG](../CHANGELOG.md). Every `@softistx/janus*` package is
public on registry.npmjs.org.

- **Sign-in by a code sent to a phone** — 0.82.0. A user type opts in with `phone: 'phone'` or `phone: { field, signUp }` and gains `phoneCode.request`, `prepare` and `confirm`: `janus` issues and checks a six-digit code, the application sends it by SMS or any channel. Numbers are E.164 and a login of the type; `signUp: true` creates the user on the first code; users carry `phoneVerified`, whose first proof drops the password and second factor like an e-mail's and sends `user.phoneVerified`. The users store keeps `phoneVerifiedAt` (`users.phoneProof`; Drizzle: `defineJanusTables({ phone: true })`). [#1063](https://github.com/softistx/janus/issues/1063) · [Guide](guide/phone-code.md)
- **Change-of-e-mail links bound to their user** — 0.81.0. `changeEmail.confirm(token, { user })`, on each type and at the root, confirms a link only for the account it was issued to, as `verifyEmail.confirm` does: another user's token is `TOKEN_UNKNOWN`, unspent, and nothing is written. Without the option it behaves as before. [#1054](https://github.com/softistx/janus/issues/1054)
- **Re-reading a challenge's passkey options** — 0.80.0. `secondFactor.passkeyOptions(challenge)` rebuilds the `passkeyOptions` `signIn` answered from the challenge alone, counting no attempt and spending nothing, through the optional `TokenStore.findToken` (memory, MongoDB, Drizzle and Redis stores), so a front end that keeps the challenge in a cookie need not keep the options there. [#994](https://github.com/softistx/janus/issues/994)
- **A policy for an unverified account that holds a social sign-in's e-mail** — 0.79.0. `social.unverifiedHolder` (`'refuse'` by default, `'replace'`, or a function per provider and address) lets a provider that vouches for the e-mail take over a user who never proved it: their password, factors, passkeys, API keys, links and sessions go first, and the answer carries `replaced: true`. [#978](https://github.com/softistx/janus/issues/978)
- **Service keys** — 0.78.0. `apiKeys.createService` makes a key that belongs to an object, has no user, survives its creator and may never expire (`lifetimes: ['…', 'never']`), with scopes, `details`, `listOwned` and `revokeOwned`; `authenticate(request, { apiKey: true, service: true })` answers it as `via: 'serviceKey'`, and `bearerCaller` as `kind: 'service-key'`. [#964](https://github.com/softistx/janus/issues/964)
- **Signed tokens** — 0.78.0. `signToken` and `verifyToken`: HMAC-signed, expiring links (download, unsubscribe) with a rotatable key list and a derived key per purpose. [#967](https://github.com/softistx/janus/issues/967)
- **Passkey step-up without a TOTP** — 0.76.0. With `passkeys.firstFactor`, `stepUp.request(user, { via: 'passkey' })` works for a passkey-only user, with user verification required. [#951](https://github.com/softistx/janus/issues/951)
- **A guard on `passkeys.signIn`** — 0.75.0. `options.guard(user)` runs once the assertion verified, before the passkey's use is recorded and before any session opens, to refuse by policy.
- **The federated proof in the session** — `federatedAmr` on a social provider maps the upstream `acr` / `amr` into `session.amr` (`mfa` and the like), fixed by configuration and limited to RFC 8176 methods; `oidcProvider` and `oidcStepUp` take it. [#937](https://github.com/softistx/janus/issues/937)
- **Counting a provider's links** — `auth.social.countLinks({ provider })`, backed by the optional `SocialLinkStore.countSocialLinks(provider)` of the memory, MongoDB (per partition) and Drizzle stores, so an app can refuse deleting a provider users are still linked through. [#930](https://github.com/softistx/janus/issues/930)
