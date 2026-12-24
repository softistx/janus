# Roadmap

Where `@softistx/janus` is heading. A direction, not a commitment: there are no
dates here, and the version something shipped in is the only number.

## Now

Nothing in progress.

## Next

- **Editing and replacing a user's own key** — a user changes the name or scopes of a key they hold, or replaces it while the old token keeps working for a grace period, so their integrations switch over without an outage, as service keys can since 0.83.0.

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

- **Ending what was e-mailed to an address** — unreleased. `revokeEmailSignIns(email)` spends every sign-in code and magic link of an address, those sent before anybody held it included, a code or link confirmed now ends the address's sign-up tokens of both kinds, and a move of a user's e-mail spends their codes and links before it is written. [#1224](https://github.com/softistx/janus/issues/1224) · [Guide](guide/users.md#ending-what-was-e-mailed--revokeemailsignins)
- **Signing up by an e-mailed code or link** — 0.100.0. `signInCode: { signUp: true }` and `magicLink: { signUp: true }` on a user type issue for an address nobody holds, writing no user, and the first `confirm` creates them with the e-mail proved and answers `created: true`; a function in place of `true` refuses the addresses of your choice. [#1220](https://github.com/softistx/janus/issues/1220) · [Guide](guide/sign-in-code.md#signing-up-on-the-first-code)
- **Keeping several codes and links live** — 0.100.0. `signInCode: { live: 'all' }` and `magicLink: { live: 'all' }` stop a `request` from cancelling the codes or links sent before; the one confirmed spends the rest. `'latest'`, the default, is unchanged. [#1219](https://github.com/softistx/janus/issues/1219) · [Guide](guide/sign-in-code.md#keeping-every-code-live)
- **Accepting an invitation as a signed-in user** — 0.99.0. `invitations.acceptAs({ code, user })` takes an invitation sent to the user's verified address: one winner among concurrent claims, `onAccepted` as the join, and the claim released when it throws. [#1203](https://github.com/softistx/janus/issues/1203) · [Guide](guide/invitations.md#accepting-as-a-signed-in-user)
- **A guard on the second factor's sign-in** — 0.95.0. `secondFactor.confirm` and `recover` take `guard(user)`, which refuses by policy once the code matched and before it is spent or any session or device token opens, as `passkeys.signIn` does. [#1182](https://github.com/softistx/janus/issues/1182)
- **Copying a user's credentials to another instance** — unreleased. `copyCredentials({ from, to, take })` copies the password hash, the TOTP seed (sealed again for the target), passkeys with their `rpId` and `userHandle` and social links onto a user of another instance: both users proved, validated before any write, never overwriting, safe to re-run, with a report of what was copied, skipped, held or in conflict, `recoveryCodesReset`, and a `user.credentialsCopied` event (a `partial` one when a run stops with part of it written, and `copiedBeforeFailure` to read what stayed). [#1166](https://github.com/softistx/janus/issues/1166) · [Guide](guide/account-merge.md)
- **Passkeys under several rpIds** — unreleased. `passkeys.legacyRpIds` keeps the credentials imported from another instance under their own rpId and user handle (`PasskeyRecord.rpId`, `userHandle`): first-factor sign-in on that entry's origins only, through `signInOptions({ rpId })`, until the entry is removed. [#1165](https://github.com/softistx/janus/issues/1165) · [Guide](guide/passkeys.md#passkeys-registered-under-another-rpid-merging-instances)
- **Creating a user under an id you already have** — unreleased. `create(fields, { id })` takes a UUIDv7 no user holds, so users moved in from another system keep their `sub`; `user.created` names it. [#1104](https://github.com/softistx/janus/issues/1104)
- **Service keys from the server, with no member** — unreleased. `apiKeys.createServiceAsSystem({ actor }, input)` creates a service key for an object from trusted server code (an operator command, a provisioning job) with no member and no session, still under the input checks and `maxActive`; it is refused until `apiKeys.service.authorizeSystem` allows it. [#1105](https://github.com/softistx/janus/issues/1105)
- **The provider's profile on a social sign-in and link** — unreleased. `social.complete` answers `profile: { name?, picture? }` on `signedIn` and `linked`, and `user.socialLinked` carries it; `picture` is an absolute `https:` URL of at most 2048 characters, else dropped. The core fetches nothing; the avatars guide shows how to import it. [#1098](https://github.com/softistx/janus/issues/1098)
- **Looking at a reset link before spending it** — unreleased. `resetPassword.inspect(token)` answers the user's id (at the root `{ id, type }`), or `null` for an unknown, spent, lapsed or stale link alike, writing nothing; `confirm(token, password, { beforeConfirm })` runs a hook of yours before the link is spent, so an application can refuse a reset on its own state with nothing written. Both read through the optional `TokenStore.findToken`. [#1185](https://github.com/softistx/janus/issues/1185) · [Guide](guide/email-flows.md#looking-at-a-link-without-spending-it--inspect-and-beforeconfirm)
- **Proving a phone from the account** — 0.84.0. `changePhone.request` and `confirm` on a type with a `phone`, as `changeEmail` is for an e-mail: a code sent to a new or unproved number, confirmed by the signed-in user, so an account whose e-mail is proved, or that holds a second factor or a passkey, can have a proved phone and keeps them. `user.phoneChanged` follows a move. [#1078](https://github.com/softistx/janus/issues/1078) · [Guide](guide/phone-code.md#proving-a-number-from-the-account-changephone)
- **Editing and replacing a service key** — 0.83.0. `apiKeys.updateOwned` changes a service key's name, scopes and details; `apiKeys.rotateOwned` issues its replacement (optionally with new settings in the same call) and lets the old token live for a grace period, through the optional `updateApiKey` store capability (memory, MongoDB, Drizzle; a new nullable `replaced_by` column on Drizzle). [#1070](https://github.com/softistx/janus/issues/1070)
- **Sign-in by a code sent to a phone** — 0.82.0. A user type opts in with `phone: 'phone'` or `phone: { field, signUp }` and gains `phoneCode.request`, `prepare` and `confirm`: `janus` issues and checks a six-digit code, the application sends it by SMS or any channel. Numbers are E.164 and a login of the type; `signUp: true` creates the user on the first code; users carry `phoneVerified`, whose first proof drops the password and second factor like an e-mail's and sends `user.phoneVerified`. The users store keeps `phoneVerifiedAt` (`users.phoneProof`; Drizzle: `defineJanusTables({ phone: true })`). [#1063](https://github.com/softistx/janus/issues/1063) · [Guide](guide/phone-code.md)
- **Change-of-e-mail links bound to their user** — 0.81.0. `changeEmail.confirm(token, { user })`, on each type and at the root, confirms a link only for the account it was issued to, as `verifyEmail.confirm` does: another user's token is `TOKEN_UNKNOWN`, unspent, and nothing is written. Without the option it behaves as before. [#1054](https://github.com/softistx/janus/issues/1054)
- **Re-reading a challenge's passkey options** — 0.80.0. `secondFactor.passkeyOptions(challenge)` rebuilds the `passkeyOptions` `signIn` answered from the challenge alone, counting no attempt and spending nothing, through the optional `TokenStore.findToken` (memory, MongoDB, Drizzle and Redis stores), so a front end that keeps the challenge in a cookie need not keep the options there. [#994](https://github.com/softistx/janus/issues/994)
- **A policy for an unverified account that holds a social sign-in's e-mail** — 0.79.0. `social.unverifiedHolder` (`'refuse'` by default, `'replace'`, or a function per provider and address) lets a provider that vouches for the e-mail take over a user who never proved it: their password, factors, passkeys, API keys, links and sessions go first, and the answer carries `replaced: true`. [#978](https://github.com/softistx/janus/issues/978)
- **Service keys** — 0.78.0. `apiKeys.createService` makes a key that belongs to an object, has no user, survives its creator and may never expire (`lifetimes: ['…', 'never']`), with scopes, `details`, `listOwned` and `revokeOwned`; `authenticate(request, { apiKey: true, service: true })` answers it as `via: 'serviceKey'`, and `bearerCaller` as `kind: 'service-key'`. [#964](https://github.com/softistx/janus/issues/964)
- **Signed tokens** — 0.78.0. `signToken` and `verifyToken`: HMAC-signed, expiring links (download, unsubscribe) with a rotatable key list and a derived key per purpose. [#967](https://github.com/softistx/janus/issues/967)
