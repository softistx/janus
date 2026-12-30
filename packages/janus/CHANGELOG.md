# @nxgt/janus

## 0.102.1

### Patch Changes

- [#1249](https://github.com/softistx/janus/pull/1249) [`f72f1ea`](https://github.com/softistx/janus/commit/f72f1eacc6f5171f8e8166fd4159fb3d41e55c5d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The type declarations now resolve under `"moduleResolution": "nodenext"` (and
  `"node16"`) as well as `"bundler"`: their relative imports carry the `.js` Node
  needs. Declaration maps (`.d.ts.map`) no longer ship. The API does not change,
  and there is nothing to adapt.
  
  `@softistx/mail` and `@softistx/telemetry` do not yet ship declarations that
  resolve under `nodenext`: with `janus-mail` or `janus-telemetry`, keep
  `bundler` if `skipLibCheck` is off.

## 0.102.0

### Minor Changes

- [#1234](https://github.com/softistx/janus/pull/1234) [`7826cf6`](https://github.com/softistx/janus/commit/7826cf6131936746538ae9ee5356f84627a420b6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Social sign-in hardening. When `social.unverifiedHolder: 'replace'` takes over an
  unverified account, the first proof also writes `user.socialLinksSince`, and a
  social link older than it is refused from then on (`FLOW_MISMATCH`) and deleted,
  should its deletion have failed during the takeover. `social.unlink` does not
  count such a link as a way in, and `copyCredentials` does not copy it. Users
  without the field are unchanged.
  
  **Custom store adapters:** keep `UserRecord.socialLinksSince` — persist it on
  insert and on the patch that carries it, read it back, and leave it absent when
  unset. The conformance case `users.socialLinksSinceSlot` fails a store that
  drops it.
  
  **Before deploying:** `@softistx/janus-mongo`, run `syncMongoStores`.

## 0.101.1

### Patch Changes

- [#1231](https://github.com/softistx/janus/pull/1231) [`39a02c6`](https://github.com/softistx/janus/commit/39a02c6b8a6394bd3e8935501d38915763857e86) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Social sign-in hardening around removed links. With
  `social.unverifiedHolder: 'replace'`, sessions are swept again once the former
  links are deleted, and one failing delete no longer stops the others. A social
  sign-in now reads its link again after writing its session: a link removed
  meanwhile refuses it with `FLOW_MISMATCH`, the session revoked or the
  second-factor challenge spent. A link flow overtaken by a proof of the e-mail
  takes its link back.

## 0.101.0

### Minor Changes

- [#1225](https://github.com/softistx/janus/pull/1225) [`6337a68`](https://github.com/softistx/janus/commit/6337a68c1ef81392be40f30f8d73f2c866ebe275) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `revokeEmailSignIns(email)`, on every user type with an e-mail, spends every
  unspent sign-in code and magic link of an address: those of the user who holds
  it, and those a type with `signUp` sent before anybody did, which no user id
  reached. The address is read as a request reads it, the answer is the same
  whether anybody holds it, and a store failure rejects with `STORE_FAILED`. It
  ends no session. The user's phone codes are `signInCode` tokens, and are spent
  too.
  
  A code or link confirmation now spends the address's outstanding sign-up tokens
  of **both** kinds before the session opens, so a link sent before the account
  existed no longer signs in after a code created it, nor the reverse. On a type
  with `signUp` this is up to two more store writes per confirmation; if they fail,
  `confirm` rejects with `STORE_FAILED` and opens no session. A `request` still
  spends nothing of the other kind.
  
  Moving a user's e-mail with `update` or `changeEmail.confirm` now spends their
  sign-in codes and magic links (phone codes included) before the new address is
  written, so a move back can no longer revive one. A sign-up code or link is held
  under the address, not the user, and is left: on a type with `signUp`, call
  `revokeEmailSignIns` for the old and the new address after a move.
  **Visible change:** a code or link sent before such a move is now refused with `TOKEN_SPENT`, no longer
  `TOKEN_STALE`, which is left to an address written outside janus and to a
  `request` in flight during the move. If the spend fails, the call rejects with
  `STORE_FAILED` and the e-mail has not changed; `changeEmail.confirm` has spent
  its change link by then.
  
  No store port changes: the existing `tokens.spendUserTokens` is used, with the
  keyed hash a sign-up token is held under as its `userId`, which a store already
  keeps verbatim. A custom store needs nothing new.

## 0.100.0

### Minor Changes

- [#1222](https://github.com/softistx/janus/pull/1222) [`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Sign up by an e-mailed code or link: `signInCode: { signUp: true }` and `magicLink: { signUp: true }` on a user type issue for an address nobody holds, writing no user; the first `confirm` creates the user with the e-mail proved, in one write, and answers `created: true`. A function in place of `true` refuses a creation (`TOKEN_UNKNOWN`). A new address is trimmed and lowercased once and that one spelling is mailed, throttled and created; one with whitespace, control or invisible characters, `<>(),;:"[]\`, more than one `@`, a form NFKC would change, or refused by the type's schema gets `null` and no e-mail. If somebody took the address meanwhile, the confirmation signs that holder in under the existing first-proof and second-factor rules. Off by default, where `request` answers `null` for nobody as before. A challenge past its attempts no longer answers an internal hash as `userId`.

- [#1221](https://github.com/softistx/janus/pull/1221) [`c21041b`](https://github.com/softistx/janus/commit/c21041b5fd4f89cefd81d4e20ead7445d014658f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `signInCode: { live: 'all' }` and `magicLink: { live: 'all' }` keep every code or
  link usable: a `request` cancels none of those sent before, and the one confirmed
  spends the rest. Two requests at once, or a stranger's, no longer cancel the code
  a user is about to type. Each code keeps its own challenge and its own five
  attempts; the mail throttle bounds how many are live. `signInCode.live` covers
  phone codes too. The default, `'latest'`, is unchanged.

### Patch Changes

- [#1222](https://github.com/softistx/janus/pull/1222) [`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `signUp` no longer answers a session when the holder of the address proved it (by a code or a link) between the account being written and its session being opened: the proof drops the password, so that session is revoked and the call rejects with `LOGIN_TAKEN`.

## 0.99.1

### Patch Changes

- [#1212](https://github.com/softistx/janus/pull/1212) [`959edb6`](https://github.com/softistx/janus/commit/959edb6e07a758dce239e129145da60cf0b5fd45) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The conformance suites date their records a century ahead. A store with a TTL
  monitor, such as MongoDB's, could delete a record whose expiry the real clock
  had passed in the middle of a case, so a case failed now and then. The suites'
  API is unchanged: every time is still passed in explicitly, and the order
  between the dates is the same.

## 0.99.0

### Minor Changes

- [#1204](https://github.com/softistx/janus/pull/1204) [`d1098c5`](https://github.com/softistx/janus/commit/d1098c5b860144048da22348c8c6418471589cbe) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `auth.invitations.acceptAs({ code, user })`: a user who is already signed in accepts an invitation sent to their verified address, without a password or a new session. It claims the invitation, records them as `acceptedBy` and calls `invitations.onAccepted`; if that throws, the claim is released. Of concurrent claims, `accept` included, exactly one wins.

## 0.98.0

### Minor Changes

- [#1198](https://github.com/softistx/janus/pull/1198) [`7ec09fd`](https://github.com/softistx/janus/commit/7ec09fdf2c5185b3bead8cd39e62e6cccb92ab0b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Search users by a fragment typed anywhere inside their login or name: `auth.list({ search })` and `auth.count({ search })`. The text is folded (accents, case, ligatures) and split into at most 4 words; each word must occur inside a login or the display name, and the words are ANDed in any order (`'lace ada'` finds `Ada Lovelace`, `'artin'` finds `martin@example.test`). Additive: `emailPrefix` and `namePrefix` are unchanged, and all the filters given must hold. It is a scan, not an index range, so it needs no migration or `syncMongoStores` run. A store of your own gains `UserFilter.search` (folded words) and two conformance cases, `users.search` and `users.search.literal`; the core exports `foldSearch`, `searchPattern` and `MAX_SEARCH_WORDS` to help. The memory store, `@softistx/janus-mongo` and `@softistx/janus-drizzle` implement it; upgrade the adapters with the core, since an adapter that ignores `search` lists everyone.

## 0.97.0

### Minor Changes

- [#1195](https://github.com/softistx/janus/pull/1195) [`74f98cf`](https://github.com/softistx/janus/commit/74f98cf79fdb520f63a059da512f4925d441dcbb) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Export `CODE_ATTEMPTS` (5) from the package entry: the number of attempts one second-factor or e-mailed code challenge takes, so a UI can word the limit without hard-coding it. Documented in the second-factor guide.

## 0.96.0

### Minor Changes

- [#1186](https://github.com/softistx/janus/pull/1186) [`90870e6`](https://github.com/softistx/janus/commit/90870e6d47f9334ce27c5b7c407602d53cb65c07) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A password-reset link can be looked at without spending it, and a reset can be refused before anything is written. `resetPassword.inspect(token)` answers the id of the user the link was issued to (at the root of several types, `{ id, type }`), or `null` for an unknown, spent, lapsed or stale link, all alike so it cannot tell which users exist; it writes nothing and leaves the link valid. `resetPassword.confirm(token, password, { beforeConfirm })` runs `beforeConfirm(user)` once the link is known to be usable and before it is spent, the password set, the e-mail marked verified or any session ended: a throw aborts with nothing written and the link still valid. Both read through the store's optional `findToken` (`UNSUPPORTED` without it).

## 0.95.0

### Minor Changes

- [#1183](https://github.com/softistx/janus/pull/1183) [`29e44f7`](https://github.com/softistx/janus/commit/29e44f71f553cc20abad0dbe3f220f59b444972c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A second-factor sign-in can be refused by policy before it opens anything. `secondFactor.confirm`, `secondFactor.recover` and `secondFactor.confirmPasskey` take a `guard(user)` option (`SecondFactorSignInOptions`), run once the code (or the passkey assertion) matched and before the challenge is spent, the factor written or any session or device token created. `secondFactorResolvers({ signInGuard })` wires it to `confirmSecondFactor` and `recoverSecondFactor`, and `passkeyResolvers({ signInGuard })` now also guards `confirmSecondFactorPasskey` (and no longer requires `firstFactor: true`), as `(user, ctx) => void | Promise<void>`, the shape of `passkeyResolvers({ signInGuard })`: a throwing guard queues no session cookie and no device-trust cookie. Needs `@softistx/janus` with the `guard` option.

## 0.94.0

### Minor Changes

- [#1180](https://github.com/softistx/janus/pull/1180) [`5fca848`](https://github.com/softistx/janus/commit/5fca848ff32dddf86d5114b60994505676399d0d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `SessionStore.reauthenticateSession(id, at, amr?)` now merges instead of overwriting: `authenticatedAt` becomes the later of the stored stamp and `at`, and `amr` is added to the stored methods (a set union that keeps their order). Two confirmations racing on one session, such as a `sessions.reauthenticate` and a step-up confirm, can no longer lower the stamp or drop a method the other proved. `@softistx/janus-mongo` merges in one `findOneAndUpdate` (`$max` on `authenticatedAt`, `$addToSet` with `$each` on `amr`), `@softistx/janus-drizzle` with `greatest()` and an array union in one `UPDATE`, `@softistx/janus-redis` in its Lua script, and the in-memory store the same way. The conformance suite gains `sessions.reauthenticateMerge`, which an adapter of your own must now pass: merge inside the write, never read, merge and write back (see the adapters guide and the troubleshooting entry).

## 0.93.0

### Minor Changes

- [#1177](https://github.com/softistx/janus/pull/1177) [`73fd292`](https://github.com/softistx/janus/commit/73fd29213c5ec8366a2be61be78f94ebf54ba590) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `copyCredentials({ from, to, take })`, an operator step that copies one user's password hash, TOTP seed (opened with the source's keys and sealed again for the target user), passkeys (with their `rpId` and `userHandle`) and social links onto a user of another janus instance, for an account merge. Both users must have proved their e-mail and phone number (`source-unproved`, `target-unproved`), a source with a second factor cannot give its password or links to a target without one (`second-factor-required`), and the two sides must be two instances (`same-instance`). Everything the plan can reach is validated before the first write; a target's own password or second factor is never overwritten; a passkey id another target user holds is left to them (`passkeys.held`) and one the target holds with another key is `conflicts`; a social subject another target user holds is refused; re-running skips what the target holds. Every refusal is a `CopyCredentialsRefusal` with a `reason` and `afterWrite`; `afterWrite` and `copiedBeforeFailure(error)` say what stayed on the target when a run stopped; a failed withdrawal rides on the original error's `cause` as `AggregateError([prior, ...failures])` (`prior` only when the error already had a cause), and a link or passkey failing or held mid-step withdraws what the step already inserted. Recovery codes cannot be copied, so the report says `recoveryCodesReset`. A run that copied something emits `user.credentialsCopied` (the report in the process only), and one that stopped with part of it written emits it with `partial: true`; `@softistx/janus-webhooks` knows the new type.

## 0.92.1

### Patch Changes

- [#1175](https://github.com/softistx/janus/pull/1175) [`37a45b2`](https://github.com/softistx/janus/commit/37a45b2e282e082fbe7cba29f7de3b53c8897e88) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Fix the outage scan failing on `sessions/amr.ts`: `provenAt` now brand-checks the proven `Date` with `util.types.isDate` instead of a `try`/`catch`, so no `catch` sits near the session code. Behaviour is unchanged: a non-Date or invalid Date is still a `TypeError`, and the instant is still copied at the call.

## 0.92.0

### Minor Changes

- [#1172](https://github.com/softistx/janus/pull/1172) [`398b5a1`](https://github.com/softistx/janus/commit/398b5a1c5091f34be5b6beca8910e500260a9ee6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Passkeys registered under several rpIds in one instance. `passkeys.legacyRpIds` lists the relying parties of credentials imported from another instance (`{ rpId, origins, relatedOrigins? }`, assertion only); a `PasskeyRecord` may carry `rpId` and `userHandle`, and `passkeys.signInOptions({ rpId })` issues the first-factor challenge for a listed relying party. A legacy credential signs in only on its entry's origins, with its own rpId hash and stored user handle, and is refused for registration, step-up and the second factor, and once its entry is removed. A record without `rpId` behaves as before. `Passkey.rpId` shows on a listed legacy passkey. The Mongo adapter stores the two optional fields; the Drizzle `passkeys` table gains the nullable `rp_id` and `user_handle` columns (apply `alter table passkeys add column rp_id text, add column user_handle text` before deploying).

## 0.91.1

### Patch Changes

- [#1169](https://github.com/softistx/janus/pull/1169) [`0f802dd`](https://github.com/softistx/janus/commit/0f802dd949869f4c81d50cce6fc586128592c851) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Harden the proof a server-side caller passes to `signInProven` and `sessions.reauthenticate`: options are read as own plain properties only (an inherited `amr` or a getter is never trusted), the `amr` list is copied by index before it is checked, a proof's `Date` is copied at the call, and a `deviceLabel` drops format, bidi and line-separator characters and is cut by character.

## 0.91.0

### Minor Changes

- [#1167](https://github.com/softistx/janus/pull/1167) [`5b47c71`](https://github.com/softistx/janus/commit/5b47c7108c65775256178c22e9d3b08033bb2968) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `signInProven` carries a proof made elsewhere: `amr` (RFC 8176, checked) and `authenticatedAt` (not in the future, not older than the session cap) are recorded on the session, and an `amr` with `mfa` skips the second-factor finish. New `auth.sessions.reauthenticate(user, sessionId, { amr, at })` raises a standing session of the user and merges the `amr`, answering `false` for a session that is not theirs. Unknown options are still a `TypeError`. janus-telemetry marks both as proven (`janus.reauthenticate.proven`, `janus.session.reauthenticated`).

## 0.90.0

### Minor Changes

- [#1155](https://github.com/softistx/janus/pull/1155) [`b834a9f`](https://github.com/softistx/janus/commit/b834a9f76d7e7dc406b0c363ad18aa9ce0ae481a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `SocialIdentity` gains optional `givenName`, `familyName` and `locale`, so a social sign-up can start an account with a first name, a last name and a language. They are trimmed and left out when the provider sends none or a blank value. The OpenID Connect engine reads `given_name`, `family_name` and `locale` from the ID token (and from userinfo, for a connection with `userinfo: true`, where the ID token lacks them); the `google`, `microsoft`, `oidc` presets and connections fill them, `github` leaves them out. `SocialProfile`, which `social.signUp` receives, carries them. Additive: nothing changes for an application that ignores them.

## 0.89.5

### Patch Changes

- [#1137](https://github.com/softistx/janus/pull/1137) [`230d86c`](https://github.com/softistx/janus/commit/230d86c0b52f8c86139f64f7f36ebda2ad9f514c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Pad the refusals of a password sign-in that come after the password matched (`USER_INACTIVE`, `EMAIL_UNVERIFIED`) to one current-cost verify too, like a wrong password: on a stored hash cheaper than the current cost they no longer answer faster than every other refusal. A success is still not padded (it rehashes).

## 0.89.4

### Patch Changes

- [#1134](https://github.com/softistx/janus/pull/1134) [`9a6f6d7`](https://github.com/softistx/janus/commit/9a6f6d75ce01f6e43afc0ff558c431ce11472378) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Pad a refused password sign-in to the difference, not a second verify: a wrong password against a stored hash cheaper than the current cost (another hasher's, or older parameters where `needsRehash` is true) now waits only what is missing to reach the estimated time of one current-cost verify, so it refuses in about the time of an unknown login instead of up to twice as long. The estimate is the median of the last nine dummy verifies of unknown logins, with one timed verify when none exists yet. `Clock` gains an optional `sleep(ms)` (used only by this padding); `fixedClock` implements it by advancing itself. A custom `Clock` needs no change; a frozen one without `sleep` never pads.

## 0.89.3

### Patch Changes

- [#1132](https://github.com/softistx/janus/pull/1132) [`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Publish on npmjs with public access: no token or scope mapping is needed to install. The published tarballs no longer carry the declaration files of the conformance fixtures.

## 0.89.2

### Patch Changes

- [#1129](https://github.com/softistx/janus/pull/1129) [`8614cdc`](https://github.com/softistx/janus/commit/8614cdc77c98c4bdea38e9916db3de35ab9f22d0) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Close a timing oracle in password sign-in: a wrong password against a stored hash cheaper than the current cost (another hasher's, or older parameters where `needsRehash` is true; a hasher with no `needsRehash` is trusted as current) now also pays a dummy verify at the current cost, so the failure takes at least as long as an unknown login's. A hash costlier than the current cost still answers slower: a known limit.
  
  Failed sign-ins on such hashes are slower by one current-cost hash. Nothing to adapt; the next successful sign-in rehashes.

## 0.89.1

### Patch Changes

- [#1122](https://github.com/softistx/janus/pull/1122) [`e097bc2`](https://github.com/softistx/janus/commit/e097bc292321795ab363d2f8c1e69ab0a0148c9c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `PasswordApi` and `ResetPasswordApi`, the types of the password operations (`signIn`, `signUp`, `resetPassword.request`, …), are documented and measured as part of the `@softistx/janus` root: a compile-only spec proves they name an instance's own `signIn` and `resetPassword`, so a wrapper or a port is typed without restating the signatures or casting. The password guide now says that `signIn` and `resetPassword` exist on every instance at run time, even when the password method is off, and that the types are what hide them. Fixes [#1121](https://github.com/softistx/janus/issues/1121).

## 0.89.0

### Minor Changes

- [#1107](https://github.com/softistx/janus/pull/1107) [`55e35a3`](https://github.com/softistx/janus/commit/55e35a3acdac04142a0892775adf6fadbe90894e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `create(fields, { id })` keeps an id the caller already has, so users moved in from another system keep the `sub` their records are keyed by. The id must be a lowercase UUIDv7 (`USER_INVALID` otherwise) and no user may hold it: a taken id is refused with `LOGIN_TAKEN`, the conflict a taken login raises, and nothing is written. `user.created` carries that id. Without `id`, the core mints one as before. The core handles it; the built-in adapters need no change, and a custom store must echo `createdAt`, `logins`, `fields` and the password hash as written from `insertUser`.

## 0.88.0

### Minor Changes

- [#1106](https://github.com/softistx/janus/pull/1106) [`3c3a6a8`](https://github.com/softistx/janus/commit/3c3a6a8760f7f46293a28bd19dce4f41201c0b28) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `auth.apiKeys.createServiceAsSystem({ actor }, input)` creates a service key from trusted server code with no member and no session. It runs the input checks and `maxActive` with the same refusal codes (each naming `createServiceAsSystem`) and records no creator. It is refused with `API_KEY_REFUSED` unless the new opt-in `apiKeys.service.authorizeSystem({ actor, owner, scopes })` allows it; the member `authorize` hook never sees a non-user. Additive: `createService` and `authorize` are unchanged.

## 0.87.0

### Minor Changes

- [#1099](https://github.com/softistx/janus/pull/1099) [`a729972`](https://github.com/softistx/janus/commit/a729972295c2a399ddade144c9ef16da89fbf82b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `social.complete` now gives the application the provider's profile: a `profile: { name?, picture? }` on the `signedIn` and `linked` answers and on the `user.socialLinked` event (exported type `SocialProfileClaims`). `picture` is kept only as an absolute `https:` URL of at most 2048 characters and `name` as a non-blank string of at most 256; anything else is dropped. Data, never a trust signal: the core fetches and stores nothing, so an application that wants the picture as the avatar downloads it and calls `avatar.set` (new recipe in the avatars guide).

## 0.86.0

### Minor Changes

- [#1092](https://github.com/softistx/janus/pull/1092) [`314f05c`](https://github.com/softistx/janus/commit/314f05cdddd0365c8469d488bbd0f6767d60a5e8) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A social provider can opt in to `satisfiesSecondFactor: true`: when its `federatedAmr` mapping grants a multi-factor session (`mfa`, or `hwk` with `user`) for the sign-in, the core opens the session without its own second-factor challenge when the user signs in through a link that already existed (the first link by e-mail is always challenged). Off by default, so every existing provider is challenged as before; a value that is not a boolean is a `TypeError`. Additive. [#1091](https://github.com/softistx/janus/issues/1091)

## 0.85.0

### Minor Changes

- [#1083](https://github.com/softistx/janus/pull/1083) [`850d308`](https://github.com/softistx/janus/commit/850d308eb6c1ca3843321b53b2ee3a2743decd8b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `apiKeys.createService` and `apiKeys.rotateOwned` take `expiresAt: Date`, an exact expiry instant, in place of `lifetime` (never both). It must be a valid date after now (`API_KEY_INVALID`, `field: 'expiresAt'`); janus sets no window, the application checks its own. `rotateOwned` with neither keeps the old key's expiry (an exact date to the millisecond, or never); a `lifetime` still counts from now. Stores need no change: they write the record's `expiresAt`.
  
  `CreateServiceKeyInput` and `RotateServiceKeyInput` are now unions: an `interface … extends` of either moves to `CreateServiceKeyBase & ({ lifetime } | { expiresAt })` (and `RotateServiceKeyBase` likewise); both bases are exported. `rotateOwned` with neither field is no longer refused, except for a never-expiring key when `lifetimes` has no `'never'`.

## 0.84.0

### Minor Changes

- [#1079](https://github.com/softistx/janus/pull/1079) [`6865ebb`](https://github.com/softistx/janus/commit/6865ebb0cbbd7145a25cac65b21016507b2a4f6a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - changePhone proves a phone number from a signed-in account, and user.phoneChanged is sent when a number moves.

## 0.83.0

### Minor Changes

- [#1072](https://github.com/softistx/janus/pull/1072) [`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Edit and replace a service key without losing its owner's integrations. `apiKeys.updateOwned(current, owner, id, { name?, scopes?, details? })` changes a standing service key, token and expiry kept. `apiKeys.rotateOwned(current, owner, id, { lifetime, grace?, name?, scopes?, details? })` inserts a new key (the overrides apply to it only) and ends the old one: at once for `grace` `0` or absent, otherwise at the earlier of its expiry and now plus `grace`, with the new key's id in the old key's `replacedBy`. A key in grace still counts against `service.maxActive` (the key being rotated excepted, so live tokens stay at most `maxActive` plus one), and a new `service.maxGrace` (default `'7d'`) caps `grace`, a longer one being refused `API_KEY_INVALID` with `field: 'grace'`; a replaced key is not in `expiring`. An edit cannot land on a replaced key: `updateApiKey` answers `null` for one. A new 409 `API_KEY_NOT_STANDING` answers a key that is revoked, lapsed or already replaced, and two concurrent rotations of one key leave one winner. Both calls need the new optional store capability `updateApiKey` (`ApiKeyUpdateMethods`), with `update` conformance cases and `ApiKeyStoreCapabilities.update`; the memory and MongoDB stores have it, and `@softistx/janus-kit`'s `KitApiKeyStore` includes it. `@softistx/janus-drizzle` stores it in a new nullable `replaced_by` column: run `alter table api_keys add column replaced_by text collate "C";` (see its migration guide). `@softistx/janus-hono`, `@softistx/janus-graphql` and `@softistx/janus-telemetry` know the new error code. The `createService`, `updateOwned` and `rotateOwned` messages now name their own call. User keys are not covered yet.

## 0.82.0

### Minor Changes

- [#1064](https://github.com/softistx/janus/pull/1064) [`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Sign in with a code sent to a phone ([#1063](https://github.com/softistx/janus/issues/1063)). A user type names its phone field — `phone: 'phone'`, or `phone: { field: 'phone', signUp: true }` — and gets `phoneCode.request`, `prepare` and `confirm`: the e-mailed code's two steps on a number, which janus issues and checks and the application sends (SMS, or any channel). The number is normalised to E.164 (separators stripped, `00` read as `+`) and kept as a login of the type; any other value is `USER_INVALID`. Same rules as `signInCode`: anti-enumeration, six digits, five attempts, `tokens.signInCode` (10 minutes), one live code per user across both channels, and a per-number count with the mail throttle's numbers in a bucket of its own. With `signUp: true`, a number nobody holds is sent a code too (`user: null`), and the first confirmation creates its user from `{ [field]: phone }`.
  
  Users of a phone type carry `phoneVerified`. The users port gains the optional `phoneVerifiedAt` (record and patch) and the capability `users.phoneProof: true`, which `createMemoryStores()` declares; `janus()` refuses a phone type over a store without it, with a `TypeError`. The first proof of a number drops the password, the second factor and the avatar and ends the sessions and API keys, as the first proof of an e-mail does, and sends the new event `user.phoneVerified` — a `switch` that exhausts `UserEventType` needs a case for it. New exported types: `PhoneConfig`, `PhoneCodeApi`, `IssuedPhoneCode`, `PreparedPhoneCode`, `PhoneProof`, `PhoneOf`. New conformance cases: `users.phoneVerifiedAtSlot` and `users.phoneVerifiedAtAbsent` (skipped, with the reason, without `phoneProof`), `users.phoneLogin` and `tokens.phoneAddress`.
  
  E-mail types are unchanged: `signInCode` keeps its shape, and `phoneVerified` is set, and reserved, only on a type with a phone. An e-mailed code's challenge given to `phoneCode.confirm`, or a phone code's to `signInCode.confirm`, is `TOKEN_UNKNOWN`. Guide: `docs/guide/phone-code.md`.
  
  A phone never stands unproved beside a second factor or a passkey: the new refusal `PHONE_CHANGE_NEEDS_PROOF` (`PhoneChangeNeedsProofError`, 409) answers an `update` that sets or moves the phone of a user who holds one, and an enrolment or passkey registration while the number is unproved. On a type with both an e-mail and a phone, a phone's first proof on an account whose e-mail is proved is refused with the same code — the account keeps its password, factor and sessions, and the unproved number is detached when the field is optional — and an e-mail's first proof removes the phone (or clears its proof). A phone field may now be optional.

## 0.81.0

### Minor Changes

- [#1055](https://github.com/softistx/janus/pull/1055) [`85d4a44`](https://github.com/softistx/janus/commit/85d4a4466a67c3368acced541af9113d0d4fbc8e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `changeEmail.confirm(token, { user })` binds the link to the signed-in user, on each type and at the root, as `verifyEmail.confirm` does: a token issued to another user is `TOKEN_UNKNOWN`, is not spent and writes nothing, so its owner can still use it. Without the option nothing changes. The option type is exported as `ChangeEmailOptions`.

## 0.80.0

### Minor Changes

- [#996](https://github.com/softistx/nxgt-janus/pull/996) [`2b0dbe9`](https://github.com/softistx/nxgt-janus/commit/2b0dbe96c81b1f88e74588a84e65c45b3d9577fb) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `auth.secondFactor.passkeyOptions(challenge)`: it re-reads a second-factor challenge's `passkeyOptions` without counting an attempt or spending the challenge, so a front end that keeps only the challenge (a cookie) can ask for the options again. It refuses an unknown, spent or lapsed challenge (`TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED`) and a user with no passkey (`SECOND_FACTOR_NOT_ENROLLED`). It rests on the new optional `TokenStore.findToken(tokenHash, kind)`, a read that writes nothing, implemented by the memory, MongoDB, Drizzle and Redis stores and covered by a `tokens.findToken` conformance case; a store without it makes `passkeyOptions` throw `UNSUPPORTED`. [#994](https://github.com/softistx/nxgt-janus/issues/994)

## 0.79.0

### Minor Changes

- [#985](https://github.com/softistx/nxgt-janus/pull/985) [`4fb5bcf`](https://github.com/softistx/nxgt-janus/commit/4fb5bcfb214d04e3c19abc7c28b5fb67ca29bf5d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Social sign-in: `social.unverifiedHolder` decides what a provider-verified
  sign-in does with a user who holds the e-mail and never proved it. `'refuse'`
  (the default) keeps `EMAIL_NOT_VERIFIED_FOR_LINK`; `'replace'` makes the
  provider's proof the first proof of the address: the user's social links, password, avatar,
  second factor, passkeys, API keys and sessions go, the e-mail is verified,
  then the account is linked and signed in. A function
  `(holder, profile) => 'refuse' | 'replace'` allows it per provider and
  address. Without it, anyone able to create an unverified account for an
  address locked its owner out of the provider sign-in.
  
  `social.complete`'s `signedIn` answer gains `replaced: boolean`, and
  `SocialSignedIn` in `@softistx/janus-graphql` gains `replaced: Boolean!`. Code
  that builds a `SocialCompleted` by hand (a test double) adds `replaced: false`.
  New type export: `SocialUnverifiedHolder`.
  
  Every first proof of an e-mail (a sign-in code or link, `verifyEmail.proveFirst`,
  `'replace'`) now also spends what a session of the former holder left
  waiting: an e-mail change, a link flow, a passkey registration and a step-up.
  Before, a `changeEmail` link asked for before the proof still moved the
  account afterwards. `social.complete` refuses, with `FLOW_MISMATCH`, a link
  flow started before the user's e-mail was proved and completed after; the
  user starts the link again. A user who holds the e-mail and lost its proof
  between the lookup and the read is refused, not linked.
  
  `@softistx/janus-telemetry`: `janus.social.signIn` carries
  `janus.social.replaced`.

## 0.78.0

### Minor Changes

- [#971](https://github.com/softistx/nxgt-janus/pull/971) [`d28753d`](https://github.com/softistx/nxgt-janus/commit/d28753ddf3def371d68e660b06e0f88c52f147c3) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Service keys: API keys that belong to an object, outlive their creator and may never expire.
  
  - `@softistx/janus`: `apiKeys.createService(current, { name, owner, scopes, lifetime, details? })`, `listOwned(owner)` and `revokeOwned(owner, id)`, on instances configured with `apiKeys.service: { authorize, maxActive? }`. `'never'` is a `lifetimes` entry that only `createService` takes. A service key has no user (`ApiKeyRecord.userId` and `expiresAt` are nullable, `details` is new) and authenticates to `authenticate(request, { apiKey: true, service: true })` as `via: 'serviceKey'` (`ServiceKeyAuthenticated`); without the option it stays anonymous. New error `API_KEY_REFUSED` (403) when `authorize` says no. The exported conformance specs gain service-key cases; a custom `ApiKeyStore` must keep a null `userId`, a null `expiresAt` and `details`.
  - **Type-level break**: `ApiKey.userId` is now `Id | null` and `expiresAt` is `Date | null` on what `get` and `listBound` answer (a service key has neither), so a consumer that reads them needs a null check. `list`, `create` and `expiring` keep answering `UserApiKey`, with both set.
  - `@softistx/janus-mongo`, `@softistx/janus-drizzle`: store the new shape. **Apply before deploying**: Mongo runs `syncMongoApiKeys(db)` (the old validator refuses a service key; `createService` fails with `STORE_FAILED`); Drizzle applies a migration (`user_id` and `expires_at` nullable, a `details jsonb` column), without which every API-key read and insert fails with `STORE_FAILED`.
  - `@softistx/janus-oauth`: `bearerCaller({ …, serviceKeys: true })` answers a service key as `kind: 'service-key'` with `userId: null`, `scopes`, `bound`, `lastUsedAt` and `details`.
  - `@softistx/janus-graphql`: `useJanus({ apiKey: 'service' })` accepts service keys; `principal()` may answer `via: 'serviceKey'`, and the user guards answer it `FORBIDDEN` (403, `extensions.reason: "serviceKey"`). `boundApiKeys` and `revokeApiKey` treat a service key as not found.
  - `@softistx/janus-telemetry`: knows the `API_KEY_REFUSED` code.

- [#969](https://github.com/softistx/nxgt-janus/pull/969) [`84c83a9`](https://github.com/softistx/nxgt-janus/commit/84c83a9f1c169584b378ec62ba26331911ca0306) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `signToken` and `verifyToken`: signed, expiring tokens (a JSON payload and an expiry under an HMAC-SHA-256, one derived key per purpose, a rotatable key list in the shape `sealerFor` takes, constant-time comparison) for download and unsubscribe links. `verifyToken` answers `null` for any bad token.

## 0.77.0

### Minor Changes

- [#962](https://github.com/softistx/nxgt-janus/pull/962) [`43fea1d`](https://github.com/softistx/nxgt-janus/commit/43fea1d89aee68d530ec6dcfbca467f43111e8aa) Thanks [@SteveGT96](https://github.com/SteveGT96)! - fix(second-factor): record amr `rec` for a recovery code ([#960](https://github.com/softistx/nxgt-janus/issues/960)). A session opened by `secondFactor.recover` (and the GraphQL `recoverSecondFactor` that calls it) now stores `amr: [..., 'rec', 'mfa']` (RFC 8176) instead of `otp`, so tokens built from the session tell a recovery-code sign-in from an authenticator code, which keeps `otp`. `AMR.recoveryCode` is `['rec', 'mfa']`. Sessions already stored keep `otp`; check for `rec` to spot a recovery-code sign-in. The session is on the result as `session.id`.

## 0.76.0

### Minor Changes

- [#956](https://github.com/softistx/nxgt-janus/pull/956) [`6c8f694`](https://github.com/softistx/nxgt-janus/commit/6c8f694068c68f763329089fb7b35f5a506da395) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Passkey step-up for a passkey-only user. With `passkeys: { firstFactor: true }`, `stepUp.request(user, { via: 'passkey' })` and `stepUp.confirmPasskey` no longer need an active TOTP, and when none stands the options ask for user verification and an assertion without it is refused (`CODE_INVALID`). Default behaviour is unchanged: without `firstFactor`, a passkey stays a second factor beside a TOTP and the step-up is `SECOND_FACTOR_NOT_ENROLLED`. Fixes [#951](https://github.com/softistx/nxgt-janus/issues/951).

- [#954](https://github.com/softistx/nxgt-janus/pull/954) [`4729f1c`](https://github.com/softistx/nxgt-janus/commit/4729f1c5e7ad4844c10dfd4564cbfbf3fe1d96e7) Thanks [@SteveGT96](https://github.com/SteveGT96)! - feat: say which second factor opened the session. `secondFactor.confirm` answers `method: 'totp'`, `secondFactor.recover` `method: 'recovery'` and `secondFactor.confirmPasskey` `method: 'passkey'` (new types `SecondFactorProof` and `SecondFactorSignedIn`), so an application can alert on a recovery-code sign-in or record its own `amr` value. The session's `amr` is unchanged and the method is not stored on it. `confirmSecondFactor` and `recoverSecondFactor` in `@softistx/janus-graphql` answer a new `method` field (`totp` or `recovery`) on `SecondFactorSignedIn`, and `confirmSecondFactorPasskey` answers `method: "passkey"` on `PasskeySignedIn` (null after `passkeySignIn`).

## 0.75.0

### Minor Changes

- [#943](https://github.com/softistx/nxgt-janus/pull/943) [`49dcac4`](https://github.com/softistx/nxgt-janus/commit/49dcac49cdb8bfb3202f7390faf7e763bc927765) Thanks [@SteveGT96](https://github.com/SteveGT96)! - feat(social): map a provider's upstream `acr` / `amr` into the session's `amr`. A social provider takes `federatedAmr: { acr?, amr? }`, a fixed mapping from upstream values to RFC 8176 methods (`mfa`, `otp`, ...), recorded beside `fed`; `SocialIdentity` gains `amr`, and `oidcProvider` / `oidcStepUp` read the ID token's claims and take the option. Nothing is mapped without it. [#937](https://github.com/softistx/nxgt-janus/issues/937)

- [#946](https://github.com/softistx/nxgt-janus/pull/946) [`894273f`](https://github.com/softistx/nxgt-janus/commit/894273ff1f6883a2e75531146eeb1ed147fee420) Thanks [@SteveGT96](https://github.com/SteveGT96)! - feat: refuse a passkey sign-in by policy before any session exists. `auth.passkeys.signIn(challenge, response, { guard })` runs `guard(user)` once the assertion verified, before the passkey's use is recorded and before the session opens; `passkeyResolvers({ firstFactor: true, signInGuard })` exposes it as `signInGuard(user, ctx)` on `passkeySignIn`, so no session or cookie is created for a refused user. `@softistx/janus-graphql` now needs the `@softistx/janus` release that holds the option.

## 0.74.0

### Minor Changes

- [#934](https://github.com/softistx/nxgt-janus/pull/934) [`554b1de`](https://github.com/softistx/nxgt-janus/commit/554b1de85689324f39aeb35929ea080fe82016e7) Thanks [@SteveGT96](https://github.com/SteveGT96)! - feat(janus): add `auth.social.countLinks({ provider })`, backed by the optional `SocialLinkStore.countSocialLinks(provider)` of the memory, MongoDB (partition-aware) and Drizzle stores, so an app can refuse deleting a provider users are still linked through. [#930](https://github.com/softistx/nxgt-janus/issues/930)

## 0.73.1

### Patch Changes

- [#935](https://github.com/softistx/nxgt-janus/pull/935) [`22938c0`](https://github.com/softistx/nxgt-janus/commit/22938c0fdcbe3e90c6f8e8ae5e8efa4d38e970fd) Thanks [@SteveGT96](https://github.com/SteveGT96)! - docs: the social guide no longer mentions the removed step-up alias.

## 0.73.0

### Minor Changes

- [#918](https://github.com/softistx/nxgt-janus/pull/918) [`c08989d`](https://github.com/softistx/nxgt-janus/commit/c08989dc80995a42b037c17f5273c29970370b6a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - feat(janus): add `secondFactor.reseal` to seal TOTP secrets again under the current key ([#915](https://github.com/softistx/nxgt-janus/issues/915)). `reseal({ batch?, after? })` visits one page of the type's users (default and at most 100), seals each secret that an older key sealed under the first of `secondFactor.keys`, and answers `{ scanned, resealed, current, skipped, unreadable, nextCursor }`; loop on `nextCursor` until it is `null`. Idempotent, resumable, and safe to run twice at once: each write is conditional on the version read, and a user who changed meanwhile is counted `skipped` (run again). A secret no held key opens is counted `unreadable` and left alone. `SecondFactorResealed` is exported.
  
  Additive: no store contract changes, so no adapter needs anything. Recovery codes are hashes and still cannot be sealed again.

## 0.72.0

### Minor Changes

- [#897](https://github.com/softistx/nxgt-janus/pull/897) [`484100e`](https://github.com/softistx/nxgt-janus/commit/484100eb5b6fd10fc3b7f3278caf9bdf6bf2072b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Resolve social providers at request time: `social.resolveProvider(name)` looks a provider up when a flow starts and again when its callback arrives, for providers kept outside the configuration (a tenant's own identity provider). A name in `providers` of any user type wins without a call to the resolver, a name that fails the provider-name pattern never reaches the resolver, `null` is `SOCIAL_PROVIDER_UNKNOWN`, and a throw (a `StoreFailure` included) propagates untouched. `providers` may be left out when a resolver is given.

## 0.71.0

### Minor Changes

- [#908](https://github.com/softistx/nxgt-janus/pull/908) [`ff9d162`](https://github.com/softistx/nxgt-janus/commit/ff9d162c77b0be6c6703a0ea6d3c156f54692782) Thanks [@SteveGT96](https://github.com/SteveGT96)! - feat(janus): record the authentication methods a session proved ([#889](https://github.com/softistx/nxgt-janus/issues/889)). `SessionRecord.amr` holds the RFC 8176 methods of the sign-in (`pwd`, `otp`, `hwk` + `user`, `fed`, `mfa` once a second factor is proved), extended by each `stepUp.confirm` and `stepUp.confirmPasskey`; `Session.amr` carries it on `authenticate` and every `SignedIn`, beside `authenticatedAt`, the time of the last proof. `AMR` (the mapping) and `isMultiFactor(session)` are exported. A session stored before reads `amr: []`.
  
  Additive. A store of your own: `SessionRecord.amr` and `TokenRecord.amr` (a second-factor challenge carries its first factor's methods; a store that drops it loses only those) are optional and `reauthenticateSession(id, at, amr?)` replaces it when given; the conformance suite has a case (`sessions.amr`). `@softistx/janus-drizzle` needs `ALTER TABLE "sessions" ADD COLUMN "amr" text[]; ALTER TABLE "tokens" ADD COLUMN "amr" text[];` (see its migrations guide); Mongo needs `syncMongoStores(db)` run before deploying (its validators are strict and now list `amr` on sessions and tokens); Redis needs nothing. A second-factor challenge issued before the upgrade loses its first-factor methods, harmlessly, within its short TTL.

## 0.70.0

### Minor Changes

- [#902](https://github.com/softistx/nxgt-janus/pull/902) [`fc6a247`](https://github.com/softistx/nxgt-janus/commit/fc6a24794c31ad9037ce8996d1eb6e17d7e52218) Thanks [@SteveGT96](https://github.com/SteveGT96)! - feat(janus): add a second factor for a passwordless user type whose identifier is an e-mail ([#891](https://github.com/softistx/nxgt-janus/issues/891)). `secondFactor` (`enroll`, `activate`, `confirm`, `recover`, `regenerateRecoveryCodes`, `disable`, `recoveryCodesLeft`) now exists on such a type, with the e-mail as the authenticator app's account name; the sign-in code, magic link, `signInProven` and social completion answer a second-factor challenge once the factor is active. A passkey first-factor sign-in asks for none. Behaviour of password types is unchanged. In an instance given `secondFactor`, those sign-ins, and `stepUp.request`, on a passwordless type with an e-mail are typed `SignInResult` instead of `SignedIn` and `StepUpByEmail | StepUpByApp` instead of `StepUpByEmail`.
  
  Migration: only if you configured `secondFactor` on a passwordless type with an e-mail (it could not be enrolled before, so nothing signed in with a challenge). Those sign-ins now return `SignInResult`: narrow on `status` (`'signedIn'` or `'secondFactor'`) before reading `token`. `stepUp.request` answers `StepUpByEmail | StepUpByApp`: narrow on `via` before reading `code`. Out of scope and still untyped on such a type: `secondFactor.confirmPasskey`.

## 0.69.0

### Minor Changes

- [#880](https://github.com/softistx/nxgt-janus/pull/880) [`66fcbe0`](https://github.com/softistx/nxgt-janus/commit/66fcbe0600adb3dbb3715a0a17ec89fa657f7936) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Per-request step-up for social sign-in: `social.start` and `social.link` take `stepUp: { acrValues?, maxAge? }` to ask the provider for a stronger or more recent sign-in on that one flow (`acr_values`, `max_age`), and `social.complete` proves it before anyone is signed in or linked.
  
  - **Ask.** `stepUp: { acrValues: ['urn:example:mfa'], maxAge: 300 }`: `acrValues` 1 to 10 visible-ASCII values, `maxAge` whole seconds from 0 to 2 592 000, at least one of the two. A malformed request is a `TypeError` from `start`.
  - **Providers opt in.** `SocialProvider.supportsStepUp?: boolean`; without it `start` throws a `TypeError` before any token, since a provider that ignores `acr_values` would look as if it had stepped up. A provider that opts in receives `flow.stepUp` (`SocialStepUpRequest | null`, `{ acrValues, maxAge }` with `null` for a part not asked) on `authorizationUrl` and `exchange`, and reports `acr?: string` and `authTime?: Date` on the `SocialIdentity` it answers.
  - **The core checks.** After `exchange`, the identity's `acr` must be one of `acrValues` and its `authTime` within `maxAge` of the core's clock, with 60 s of tolerance each way (`maxAge: 0` means "within about a minute"). A missing `acr` or `authTime` counts as unmet. A flow that does not hold up is the new `SocialError` code `SOCIAL_STEP_UP_UNMET` (403, `reason: 'acr' | 'authTime'` for logs only), the flow spent. `@softistx/janus-hono`'s callback redirects it with `?socialError=SOCIAL_STEP_UP_UNMET`.
  - **Bound into the flow.** The request travels in the flow cookie (six parts when set, the four it always had when not) and in the stored binding, so editing or removing it is `FLOW_MISMATCH`. A flow without `stepUp` keeps a byte-identical cookie and binding; a flow in flight across a deploy is unaffected, and an older instance reading a six-part cookie answers `FLOW_MISMATCH`.
  - **Echoed.** `social.complete` answers `stepUp: SocialStepUpProof | null` (`{ acrValues, maxAge, acr, authTime }`) on `signedIn`, `secondFactor` and `linked`; on `secondFactor` it is not asked again at `confirm`. New exports: `SocialStepUp`, `SocialStepUpProof`, `SocialStepUpRequest`.
  
  **Trap: check `result.stepUp`.** A plain flow and a flow started with `stepUp` complete at the same callback, so a visitor can swap a plain flow cookie into it; it is genuine and signs in with `stepUp: null`. When a sensitive action follows the callback, allow it only when `result.stepUp !== null`.
  
  Existing code: `SocialCompleted` gains `stepUp` (always present, `null` for a plain flow), and `SocialProvider` gains an optional `supportsStepUp` and a `stepUp` field on the two calls it receives (a provider written against the old shape still compiles, since a method may take fewer fields, and is simply not asked for a step-up). **An identity that carries `acr` or `authTime` must have them well formed even on a plain flow** (`acr` a string of at most 256 characters, `authTime` a valid `Date`), else `PROVIDER_ERROR` with `reason: 'refused'`. `@softistx/janus-social` supports it from 0.5.0.

### Patch Changes

- [#881](https://github.com/softistx/nxgt-janus/pull/881) [`9dbdfd5`](https://github.com/softistx/nxgt-janus/commit/9dbdfd588b80ec5c2d6172284cc6551ec617dfb0) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Internal file split of the social types (`SocialLink` and `SocialFlowStart` move to their own file, still exported from the same places); no API change. A `SOCIAL_STEP_UP_UNMET` a provider throws at `social.complete` now carries the flow's `provider`, `returnTo` and `flowSpent: true`, as a `PROVIDER_ERROR` does.

## 0.68.2

### Patch Changes

- Republish with the built `dist/`. The previous versions (janus 0.68.1, janus-oauth 0.20.0, janus-oauth-mongo 0.17.0, janus-oidc 0.3.29) were published without their build and cannot be resolved; skip them and take this version instead. No code change.

## 0.68.1

### Patch Changes

- [#868](https://github.com/softistx/nxgt-janus/pull/868) [`89a28ca`](https://github.com/softistx/nxgt-janus/commit/89a28cab949b801e1861fcd574190099705d1b2f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the second-factor throttle window is separate from the regenerate window; troubleshooting entries for the two `secondFactor.throttle` wiring TypeErrors.

## 0.68.0

### Minor Changes

- [#866](https://github.com/softistx/nxgt-janus/pull/866) [`d521348`](https://github.com/softistx/nxgt-janus/commit/d521348143c93d2dea80dc115adfb640baf5278a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Wrong second-factor codes at sign-in are now limited per account, not only per challenge ([#865](https://github.com/softistx/nxgt-janus/issues/865)). `secondFactor.confirm` and `secondFactor.recover` count every code tried, on any challenge of the account, in a per-account window: `secondFactor.throttle`, `{ attempts: 10, window: '15m' }` by default, `false` to count nothing. Past the limit they refuse, the right code included, with `CODE_INVALID`, `attemptsLeft: 0`, `reason: 'throttled'` and `retryAfter`, and leave the challenge unspent. The window is the account's own, apart from the one `regenerateRecoveryCodes`, `spendRecoveryCode` and a step-up share. **The default tightens behaviour**: an account that tries more than ten second-step codes in 15 minutes, challenges included, is refused until the window ends. New type `SecondFactorThrottleConfig`.

## 0.67.0

### Minor Changes

- [#857](https://github.com/softistx/nxgt-janus/pull/857) [`3cd8a84`](https://github.com/softistx/nxgt-janus/commit/3cd8a8462932b8a4015886bcb54c9289b74bc62e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Say why an invitation code is refused. `INVITATION_INVALID` keeps its code and its `field: 'code'`, and now carries a `reason`: `unknown` (no such code), `expired` (pending past its lifetime), `accepted` or `revoked`, on `invitations.accept` and `invitations.preview`. `@softistx/janus` exports the `InvitationRefusal` type and sets `JanusError.reason`; `@softistx/janus-graphql` puts it in `extensions.reason` of an `INVITATION_INVALID` (and of no other code). A code the invitation of which cannot be told from an unknown one (an inactive account, a taken login, a claim lost to a concurrent write, a type no longer configured) stays `unknown`. The change is additive.

## 0.66.0

### Minor Changes

- [#848](https://github.com/softistx/nxgt-janus/pull/848) [`32d6288`](https://github.com/softistx/nxgt-janus/commit/32d6288c7538d9716d630f66fb84e63ce8dea046) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Search users by display name: `auth.list({ namePrefix })` and `auth.count({ namePrefix })` keep the users whose name starts with the prefix, case-insensitively and as plain text, beside `emailPrefix` (both must hold). The cursor is the last id, as with `emailPrefix`: pass the same filters with every page. The name is the schema field `displayName` names (`name` when absent), folded by the core (NFKC, lowercase, white space collapsed, first 128 characters) into a new optional `nameKey` on the user record, and searched from an index: `(type, nameKey)` in `@softistx/janus-mongo` (created by `syncMongoStores`) and `users_type_name_key` over a new nullable `name_key` column in `@softistx/janus-drizzle` (**a migration is needed**, and a backfill for users written before). A store of your own gains `UserFilter.namePrefix`, `UserRecord.nameKey` and `UserPatch.nameKey`, and two conformance cases (`users.namePrefix`, `users.nameKeySlot`) carry them; upgrade the adapters with the core, since an adapter that ignores `namePrefix` lists everyone.

## 0.65.0

### Minor Changes

- [#827](https://github.com/softistx/nxgt-janus/pull/827) [`8df5702`](https://github.com/softistx/nxgt-janus/commit/8df570286ff6b872b447cd623da576f9e423c409) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept WebAuthn related origins: `passkeys.relatedOrigins?: string[]` lists origins on another host than `rpId` (https, or the local dev hosts `origins` already allows; no path). They skip the on-`rpId` check and are accepted beside `origins` by registration and sign-in. `origins` keeps its strict rule, and its off-`rpId` error now points to the new option. The application serves `/.well-known/webauthn` on the `rpId` host.

## 0.64.0

### Minor Changes

- [#773](https://github.com/softistx/nxgt-janus/pull/773) [`a7722d0`](https://github.com/softistx/nxgt-janus/commit/a7722d0c785e9f3f8cff4fa6d3549ad3d893f1b8) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `secondFactor.spendRecoveryCode(user, code, options?)`, which spends one recovery code outside a sign-in, for an app that checks a user's recovery code from an existing session (turning the second factor off for a lost phone). It answers `{ user, recoveryCodesLeft }` and opens no session, sends no event and no sign-in notice. Its attempts are counted per user per 15-minute window, five, in the count `regenerateRecoveryCodes` and a step-up confirmed with the app share: past the fifth, every call is `CODE_INVALID` with `attemptsLeft: 0`, `reason: 'throttled'` and `retryAfter`, the right code included. A code that does not match or was already used is `CODE_INVALID` with `attemptsLeft`; a user without an active factor is `SECOND_FACTOR_NOT_ENROLLED`. Fixes [#770](https://github.com/softistx/nxgt-janus/issues/770).

## 0.63.0

### Minor Changes

- [#768](https://github.com/softistx/nxgt-janus/pull/768) [`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `apiKeys.get(id, { owner? })`, which reads one key by id (`null` for an
  unknown id or, with `owner`, another user's key), and a `bound` option on
  `apiKeys.list(user, { bound })` that lists one user's keys bound to an object
  (`null` for the unbound ones). A new optional `ApiKeyStore` capability,
  `userBound` (`listUserBoundApiKeys`, typed `ApiKeyUserBoundMethods`, needs
  `bound`), makes the filter one read; a store without it is filtered by the core
  reading the user's keys 100 at a time. The conformance suite gains the
  `apiKeys.userBound.*` cases and `outage.listUserBoundApiKeys`, skipped for a
  store without the capability. `createMemoryApiKeys()` has it.
  
  Fixes [#736](https://github.com/softistx/nxgt-janus/issues/736)

## 0.62.0

### Minor Changes

- [#766](https://github.com/softistx/nxgt-janus/pull/766) [`65505b7`](https://github.com/softistx/nxgt-janus/commit/65505b7a1d060365bb970d0114893c2989f71539) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `background(log?)`, a fire-and-forget runner for work that must not delay a response, such as the mail of a sign-up or password-reset flow that answers the same whether or not the account exists. `run(name, task)` starts `task` on a later microtask and never throws: a rejection, or an error thrown synchronously, is logged as `<name> failed in the background: <error>` through `log` (default `console.error`). `settled()` resolves once no task is running, including tasks started while it waits, so a spec can await it before reading the outbox. Import `background` and the `Background` and `BackgroundLog` types from `@softistx/janus`; you can delete a hand-written runner.
  
  Fixes [#757](https://github.com/softistx/nxgt-janus/issues/757)

## 0.61.1

### Patch Changes

- [#759](https://github.com/softistx/nxgt-janus/pull/759) [`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Install from npm.softistx.com; published to npm.softistx.com and GitHub Packages.

## 0.61.0

### Minor Changes

- [#744](https://github.com/softistx/nxgt-janus/pull/744) [`bf857ba`](https://github.com/softistx/nxgt-janus/commit/bf857ba7e89d42553d095c16f3c46743e3dd597f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `user.apiKeyCreated` and `user.apiKeyRevoked` user events, in `UserEventType`. `apiKeys.create` sends the first once the key is stored. Every path that revokes keys sends the second: `apiKeys.revoke`, `apiKeys.revokeAll`, `apiKeys.revokeAllBound`, and the password reset and first proof of an e-mail that revoke the user's keys. A bulk revoke sends ONE event carrying the new `count` (on `UserEvent` and `EventExtras`, `user.apiKeyRevoked` only, in the process like `formerEmail`); a call that revokes nothing, a key already revoked included, sends none. The events name the user (`userId`, `userType`) and never a key id or a secret. `revoke`, `revokeAll` and `revokeAllBound` read the user once before the write, and only when a listener is set. A `switch` on `event.type` that was exhaustive now needs the two cases.

## 0.60.0

### Minor Changes

- [#734](https://github.com/softistx/nxgt-janus/pull/734) [`7b318e2`](https://github.com/softistx/nxgt-janus/commit/7b318e2aa685e147cf2b03fc23b7a5e9ea0077f7) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Scoped and bound API keys, and expiry notices. `apiKeys.create` takes optional `scopes` (1 to 32 OAuth scope tokens) and a `bound` object (`{ type, id }`), stored with the key and answered on the key principal (`principal.scopes`, `principal.bound`, `null` when unset) for the application to enforce. `apiKeys.listBound(object, page?)` and `apiKeys.revokeAllBound(user, object)` list and revoke the keys bound to one object; `apiKeys.expiring({ within })` and `apiKeys.markExpiryNotified(id)` let a sweep warn a user once before a key lapses. They rest on two optional `ApiKeyStore` capabilities, `bound` (`listBoundApiKeys`, `revokeBoundApiKeys`) and `expiryNotice` (`listExpiringApiKeys`, `markApiKeyExpiryNotified`), with their conformance cases, skipped for a store without them; using one on such a store is a `TypeError`. Keys created without scopes or bound are stored and answered as before; an `ApiKey` or `KeyAuthenticated` built by hand (a test double) adds `scopes` and `bound`, `null` when unset. `ApiKeyStore` now extends `ApiKeyStoreBase` with the two capabilities optional: an adapter that has one implements `ApiKeyStore, ApiKeyBoundMethods` to have the pair checked. `createMongoApiKeys` has both capabilities and a new partial `bound` index: run `syncMongoApiKeys(db)` before deploying, since the validator the previous sync wrote refuses the new fields (`STORE_FAILED`, `Document failed validation`) until it does.

- [#738](https://github.com/softistx/nxgt-janus/pull/738) [`6b0e8d1`](https://github.com/softistx/nxgt-janus/commit/6b0e8d1437134794e053b6297f68e344f8c85e62) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `sealerFor(keys, purpose)` seals an application's own secrets at rest with the keys `janus()` and `parseSealingKeys` take. It returns `{ seal(id, plaintext), unseal(id, sealed), sealWith, needsReseal(sealed) }`: AES-256-GCM in the `v1.<key id>.<iv>.<ciphertext and tag>` form with the id as additional data, the first key seals and every key opens, so keys rotate by id. The key of each entry is derived for the purpose, so a value never opens under another purpose or under the second factor's keys. `unseal` answers `null` on any failure instead of throwing. An invalid key list, a purpose that is empty, over 256 characters or badly formed (a NUL or a lone surrogate), and a `seal` id or plaintext that is empty, not a string or badly formed are a `TypeError`; `unseal` answers `null` for such an id. `unseal` also emits a `JANUS_SEALER_UNKNOWN_KEY` process warning once per unknown key id (named by its length when it is 43 characters or more, never echoed), so a key dropped too early does not fail silently. New type `PurposeSealer`. Fixes [#735](https://github.com/softistx/nxgt-janus/issues/735).

## 0.59.0

### Minor Changes

- [#724](https://github.com/softistx/nxgt-janus/pull/724) [`6526e13`](https://github.com/softistx/nxgt-janus/commit/6526e135ca4983c0e4eeffba8b3ad61a49bd86f2) Thanks [@SteveGT96](https://github.com/SteveGT96)! - List and revoke one user's sessions at the auth level. `auth.sessions.list(user)` answers the standing sessions (`id`, `createdAt`, `authenticatedAt`, `expiresAt`, `device?`, `lastUsedAt?`), newest first; `auth.sessions.revoke(user, sessionId)` ends one and answers `false` for a session that is not the user's. Any sign-in takes `{ deviceLabel }` (a user agent, say), recorded as `device`; `authenticate` sets `lastUsedAt` when it renews a session. The `SessionStore` port gains the optional `listUserSessions(userId, now)` and a third, optional `lastUsedAt` argument on `extendSession`; the Mongo, Drizzle and Redis adapters implement both. `janus-drizzle` needs a migration: two nullable columns on `sessions` (`device`, `last_used_at`). Records written before keep listing. `sessions` is now a reserved user type name, like the other keys of the `janus()` answer.

- [#726](https://github.com/softistx/nxgt-janus/pull/726) [`75c2914`](https://github.com/softistx/nxgt-janus/commit/75c2914b4385713063ccbe46d2281428277205b2) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Search users by e-mail prefix and count them. `list({ emailPrefix })` keeps the users whose e-mail starts with the prefix (case-insensitive, plain text, answered from the logins index in the memory, MongoDB and PostgreSQL stores), and the new `count({ emailPrefix? })` answers the total apart from the page. Store authors: `UserPageRequest` gains an optional `loginPrefix` (now `UserFilter`'s) and `UserStore` gains `countUsers(filter)`, which every store must answer; the conformance suite covers both, with `.`, `+`, `%`, `_` and `\` in the prefix.

- [#725](https://github.com/softistx/nxgt-janus/pull/725) [`0f3f0e5`](https://github.com/softistx/nxgt-janus/commit/0f3f0e5816dc7dfce8d148f0dfaeced5f32b8160) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `setEmailVerified(user, verified, options?)` on every user type with an e-mail: an administrator's way to set or clear the `emailVerified` flag alone. Unlike `verifyEmail.proveFirst`, it keeps the password, avatar and second factor and revokes no session or API key. Turning the flag on sends `user.emailVerified`.

## 0.58.1

### Patch Changes

- [#703](https://github.com/softistx/nxgt-janus/pull/703) [`b4f2897`](https://github.com/softistx/nxgt-janus/commit/b4f2897487eb30bdec71a1939d291a2ed8198dd7) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `passkeys.register` withdraws its passkey (`EMAIL_UNVERIFIED`) when, after the insert, the user's e-mail or its verification date is no longer what the call checked: an e-mail moved and proved again between the check and the insert no longer leaves a passkey registered before that proof. Fails closed.

- [#702](https://github.com/softistx/nxgt-janus/pull/702) [`a58fba5`](https://github.com/softistx/nxgt-janus/commit/a58fba55c8185465b93f2b5a47c378a982eda715) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The roadmap lists 0.57.0 and 0.58.0 under Shipped.

## 0.58.0

### Minor Changes

- [#700](https://github.com/softistx/nxgt-janus/pull/700) [`3cc1970`](https://github.com/softistx/nxgt-janus/commit/3cc1970c3c02644557b4c905e324d644aa0df61c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `update` now refuses to move the e-mail of a user who holds a second factor (active or waiting) or at least one passkey ([#699](https://github.com/softistx/nxgt-janus/issues/699)). It throws the new `EmailChangeNeedsProofError` (`EMAIL_CHANGE_NEEDS_PROOF`, status 409) and writes nothing: the new address is unproved, and its first proof by code or link would drop the factor and the passkeys. Move such an e-mail with `changeEmail`, which proves the new address and keeps them. An `update` that keeps the e-mail (a change of case included), changes other fields, or targets a user with neither is unchanged. `passkeys.register` also re-reads the e-mail after its insert and withdraws the passkey when it stopped being proved. `janus-hono` and `janus-graphql` answer the code with its 409 through `statusOf`, and `janus-telemetry` records it as a refusal. An exhaustive switch over `JanusErrorCode` must handle `EMAIL_CHANGE_NEEDS_PROOF`.

## 0.57.0

### Minor Changes

- [#696](https://github.com/softistx/nxgt-janus/pull/696) [`8422bd9`](https://github.com/softistx/nxgt-janus/commit/8422bd907dc35632bce7486dff8a204ba9296f05) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `secondFactor.enroll`, `secondFactor.activate`, `passkeys.registrationOptions` and `passkeys.register` now refuse a user whose e-mail was never verified, on a type that holds an e-mail, with `EMAIL_UNVERIFIED` (403, `EmailUnverifiedError`). Before, an account could enroll a factor or register a passkey and lose it unannounced at its first sign-in by code or link, since `proveFirstEmail` removes the factors and passkeys of an unproved account. **Behaviour change, on by default**: an app that offers enrollment before the e-mail is proved must send `verifyEmail` first (or refuse the screen while `user.emailVerified` is false); a passkey beside a TOTP, which was allowed on an unverified account, is refused too. A type with no e-mail is not asked, and the first-proof removal is unchanged for a factor stored earlier. Fixes [#693](https://github.com/softistx/nxgt-janus/issues/693).

- [#695](https://github.com/softistx/nxgt-janus/pull/695) [`c9fb89d`](https://github.com/softistx/nxgt-janus/commit/c9fb89d84a185790f674acc676558d6d1aa2150a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `verifyEmail.confirm(token, { user })`, on each type and at the root, binds the confirmation to one user: a token issued to another user is `TOKEN_UNKNOWN`, is not spent and writes nothing. `TokenStore.consumeToken` takes an optional fourth `userId` that is part of the atomic spend; the memory, MongoDB, Drizzle and Redis stores and the conformance suite implement it.

## 0.56.0

### Minor Changes

- [#686](https://github.com/softistx/nxgt-janus/pull/686) [`75c2628`](https://github.com/softistx/nxgt-janus/commit/75c2628a9a00706f857c2b49ab8f22d9bbd24bcf) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `janus({ magicLink: { enabled: false } })` switches magic-link sign-in off ([#684](https://github.com/softistx/nxgt-janus/issues/684)). `magicLink.request`, `prepare` and `confirm` then throw the new `MagicLinkDisabledError` (`MAGIC_LINK_DISABLED`, status 404) before any store access, so nothing is counted, issued, spent or sent. `auth.magicLink.enabled` exposes the state so a UI can hide the button. The default is `true`: nothing changes for current consumers. `janus-hono` and `janus-graphql` answer the code with its 404 through `statusOf`, and `janus-telemetry` records it as a refusal, not a failure. An exhaustive switch over `JanusErrorCode` must handle `MAGIC_LINK_DISABLED`.

## 0.55.0

### Minor Changes

- [#677](https://github.com/softistx/nxgt-janus/pull/677) [`6d88c18`](https://github.com/softistx/nxgt-janus/commit/6d88c18990daf2763cd7bfa48a39c8f7ba25f063) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept `http` passkey origins on `*.localhost` subdomains in development: `passkeys.origins` now allows `http://<name>.localhost` on any port (for example `http://tenant.app.localhost:3000`, with that host or a parent as `rpId`) beside `http://localhost` and `http://127.0.0.1`. Browsers treat every `*.localhost` host as a secure context, so a multi-tenant development setup keeps passkeys on. Any other `http` host is still refused, and an origin must still be on `rpId`.

## 0.54.0

### Minor Changes

- [#670](https://github.com/softistx/nxgt-janus/pull/670) [`d0f2604`](https://github.com/softistx/nxgt-janus/commit/d0f2604bb71e947bc0612d65a8ed78217c35b74a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - First-factor passkeys no longer need `secondFactor`: with `passkeys: { firstFactor: true }` and no TOTP, `janus()` wires without a sealing key (nothing is sealed), and `auth.passkeys` is on the type. Passkey origins now also accept `http://127.0.0.1` on any port, beside `http://localhost`, for local development; any other `http` host is still refused.

### Patch Changes

- [#673](https://github.com/softistx/nxgt-janus/pull/673) [`ef5450e`](https://github.com/softistx/nxgt-janus/commit/ef5450eb52ffa159540379cdfb152ab3e775f57a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Fix the instance type hiding `passkeys` for a user type with no password login: with `passkeys: { firstFactor: true }`, `auth.passkeys` (`registrationOptions`, `register`, `list`, `rename`, `remove`, `signInOptions`, `signIn`) is now typed whatever the type's login, so a passwordless type no longer needs a cast. The `secondFactor` configuration requirement for passkeys is unchanged.

## 0.53.0

### Minor Changes

- [#663](https://github.com/softistx/nxgt-janus/pull/663) [`2e43c66`](https://github.com/softistx/nxgt-janus/commit/2e43c66891cbfe6564183c794ec205168e78281b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - An absolute session lifetime: `session: { absolute: '30d' }` on a user type refuses a session older than the cap since it was opened, however recently it was used, and no renewal extends it past the cap. A `lifespan` longer than the cap ends at the cap. Absent, nothing changes. It also applies to `stepUp.confirm`.

- [#662](https://github.com/softistx/nxgt-janus/pull/662) [`7332dcf`](https://github.com/softistx/nxgt-janus/commit/7332dcf89946f18a7ba6b8cdbfd6cb18d650b28b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Passkey as a first factor (passwordless sign-in). With `passkeys: { firstFactor: true }`, a user registers a passkey without an active TOTP, `auth.passkeys.signInOptions()` and `auth.passkeys.signIn(challenge, response)` open a session with the passkey alone (user verification required, `authenticatedAt` set), and disabling TOTP keeps the passkeys. A refused assertion throws `CredentialError` with the new reason `'passkey'`; a missing, spent or lapsed challenge is a `TOKEN_*` error. The `PasskeyVerifier` port's `registrationOptions` input gains an optional `discoverable`. With a first factor, a type that has an e-mail registers a passkey only once the e-mail is verified (`EMAIL_UNVERIFIED`), and the assertion must carry the user handle. `signInOptions` and `signIn` are on the type only with `firstFactor: true` as a literal. Default behaviour is unchanged.

## 0.52.0

### Minor Changes

- [#658](https://github.com/softistx/nxgt-janus/pull/658) [`855ea05`](https://github.com/softistx/nxgt-janus/commit/855ea05e434c2361b21b986c88ab779e6375832d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `createJanusIssuers({ resolve, build, cache?, clock? })`, a bounded per-issuer cache of `janus()` instances for an application that serves several tenants: `forRequest(request)` resolves the issuer, builds its instance once (concurrent first requests share the build), rebuilds it when `resolve` answers a new `version`, evicts the least recently used past `cache.max` or idle past `cache.idle`, and answers `null` for an unknown issuer; `evict(issuer)` drops one. It is the counterpart of `createOAuthIssuers` in `@softistx/janus-oauth`. `janus()` itself does not change.

## 0.51.0

### Minor Changes

- [#626](https://github.com/softistx/nxgt-janus/pull/626) [`43e80ce`](https://github.com/softistx/nxgt-janus/commit/43e80cedb75be2b57ff2b0e22393bf762eeb09eb) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `InvitationStore` gains an optional `findPendingInvitation(scope, email)`: the pending invitation of an address in a scope, lapsed or not, or `null`. `issue` and `importHistory` use it instead of paging every pending invitation of the scope and comparing addresses client-side; a store without it is paged as before. The memory store implements it and the invitation conformance suite checks it (`invitations.find-pending`, skipped when absent). Fixes [#624](https://github.com/softistx/nxgt-janus/issues/624)

## 0.50.0

### Minor Changes

- [#612](https://github.com/softistx/nxgt-janus/pull/612) [`4d06e5e`](https://github.com/softistx/nxgt-janus/commit/4d06e5e12ec15bc59d7e99b4020593f88dd27ffc) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Import an older system's invitation history with `auth.invitations.importHistory(records, { dryRun })`: accepted, revoked and lapsed pending invitations are copied in as history, with no event, mail or code. Idempotent by `(scope, key)` (the id is derived from them), reported per record (`inserted`, `present`, `refused` with a `reason`), at most 1000 records per call. The invitation store conformance suite gains a case for a `codeHash` that is not hex. See [Migrating invitations](docs/guide/migrating-invitations.md). Fixes [#599](https://github.com/softistx/nxgt-janus/issues/599).

## 0.49.0

### Minor Changes

- [#611](https://github.com/softistx/nxgt-janus/pull/611) [`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `invitations.list` and `invitations.count` take `lapsed: 'exclude' | 'only'`: `'exclude'` leaves lapsed invitations (stored `pending`, `expiresAt` at or before now) out and keeps every other record, `'only'` keeps only them, absent changes nothing, and with `status` it intersects. The list cursor is bound to it. The `InvitationStore` port gains `lapsed: { mode, now } | null` on `InvitationPageRequest` and `InvitationFilter` (`InvitationLapsedFilter`): a custom `InvitationStore` must honour `filter.lapsed` in `listScopeInvitations` and `countScopeInvitations`, which the new conformance cases check; the memory store does. Fixes [#598](https://github.com/softistx/nxgt-janus/issues/598)

## 0.48.1

### Patch Changes

- [#609](https://github.com/softistx/nxgt-janus/pull/609) [`743454c`](https://github.com/softistx/nxgt-janus/commit/743454c3875c332bdb132443b1683cbce7b5ae83) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: `CursorFilterMismatchError` in the README's error classes, the `invitations.list` cursor from before the upgrade (refused as `INVALID_CURSOR`), and a shorter statement of how concurrent `invitations.issue` calls end.

## 0.48.0

### Minor Changes

- [#605](https://github.com/softistx/nxgt-janus/pull/605) [`9570691`](https://github.com/softistx/nxgt-janus/commit/9570691233cf68b3fb986ae52692b7473f5a4ad7) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `invitations.list`: `nextCursor` now carries a fingerprint of the list it was issued for (scope, status, role, ref and order). Passed back with another filter or order, it is refused with the new `CursorFilterMismatchError` (`CURSOR_FILTER_MISMATCH`, 400) instead of paging through the other list; a cursor that is not one `list` issued stays `INVALID_CURSOR`. The binding is in the core, so every store has it, and stores still receive and return plain ids. `janus-graphql` answers the new error as `BAD_USER_INPUT`; `janus-hono` and `janus-telemetry` know the code. Cursors are opaque: one held from before this release is `INVALID_CURSOR`, so a client restarts its paging after the upgrade.

### Patch Changes

- [#604](https://github.com/softistx/nxgt-janus/pull/604) [`55f2f3f`](https://github.com/softistx/nxgt-janus/commit/55f2f3f2a589cf11b25d6af7275e8cee231ea481) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `invitations.issue`: concurrent issues for one address no longer revoke each other's invitation. An issue replaces only the invitation that was pending when it began; when a concurrent issue wins the place first, the loser throws `INVITATION_PENDING` and leaves the winner pending, so exactly one invitation stays pending. The store conformance suite gains `invitations.insert.one-pending.concurrent`, which holds that a store's `insertInvitation` is atomic for one scope and address (no schema or validator change).

## 0.47.0

### Minor Changes

- [#588](https://github.com/softistx/nxgt-janus/pull/588) [`37df454`](https://github.com/softistx/nxgt-janus/commit/37df454839b3ffb2c35a26e32189720ade4be775) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `invitations.get({ id, scope })` reads one invitation by id: the same `Invitation` as `list` (with `ref`), or `null` when it is unknown or absent from that scope. One store read through the existing `InvitationStore.findInvitation`, so no store changes: a store outage throws, it is never `null`. `@softistx/janus-graphql` resend and revoke read the stored invitation with `get` instead of paging the scope's list. The conformance case `invitations.get` checks `findInvitation`'s scope and absence. Fixes [#577](https://github.com/softistx/nxgt-janus/issues/577).

- [#590](https://github.com/softistx/nxgt-janus/pull/590) [`2bf2fcb`](https://github.com/softistx/nxgt-janus/commit/2bf2fcbd557caab29ccc716b0efc295e7901a915) Thanks [@SteveGT96](https://github.com/SteveGT96)! - One `invitations` block serves several user types, and a user type may have no password. `invitations.type` takes a user type or a **list** of them (list first the type older invitations were issued for: a stored invitation with no `type` reads as the first one listed); `invitations.issue` takes `type`, typed as the listed names (required with several, optional with one; at run time an absent or unlisted type is `INVITATION_INVALID` with `field: 'type'`), fixed at issue and kept by `resend` and `revoke`; `Invitation.type` and `InvitationPreview.type` answer it, and `create`, `beforeAccept` and `onAccepted` get it on `invitation`. One pending invitation still holds a scope and address across types. A stored type that is no longer configured is still listed but `preview` and `accept` answer `INVITATION_INVALID`. A type with no password can be invited (it needs an e-mail): `preview` answers `needsPassword: false`, `accept` ignores a `password` and makes or proves the user and signs them in, or answers `signIn` for a proved account. Wiring errors name the list (`must be a user type, or a non-empty list of distinct user types`, `is listed twice`), and the compile-time checks refuse a listed type that is unknown, has no e-mail or has a password login that is not the e-mail, an empty list and a name listed twice. The `InvitationStore` port gains an optional `InvitationRecord.type`, **stored as given, `null` included**: with several types `issue` reads the record back once and throws a `TypeError` when a store dropped it; the memory store and the conformance suite (`invitations.insert.type`) cover it. `@softistx/janus-mongo` stores `type` in its strict validator: **run `syncMongoInvitations` before deploying**. `@softistx/janus-drizzle` adds a nullable `invitations.type` column: **a migration is needed if you use invitations** (migrations guide, "To 0.19"). The GraphQL SDL (`@softistx/janus-graphql`) issues only single-type configurations until its own `type` argument lands ([#572](https://github.com/softistx/nxgt-janus/issues/572)). Fixes [#567](https://github.com/softistx/nxgt-janus/issues/567).

- [#589](https://github.com/softistx/nxgt-janus/pull/589) [`8e176af`](https://github.com/softistx/nxgt-janus/commit/8e176af2be6e5899efeaff59ba049c81187af9d8) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The invitation record says who revoked it and who last resent it. `invitations.revoke({ id, scope, by? })` and `invitations.resend({ id, scope, by? })` take `by`, the actor's user id (optional: existing calls keep working); `Invitation` gains `revokedBy` and `resentBy`, both `null` when not given or never done, and `resentBy` is the last resender (a resend naming nobody resets it to `null`). The `invitation.revoked` and `invitation.resent` events carry `by` when it was given. The `InvitationStore` port gains optional, additive `InvitationRecord.revokedBy` and `resentBy` (and the same keys on `InvitationPatch`); `createMemoryInvitations` and the conformance suite (`invitations.update.actors`) cover them. `@softistx/janus-mongo` stores both fields; documents stored before read as `null`. **Upgrading `@softistx/janus-mongo`: run `syncMongoInvitations` (or `syncAll`) before deploying** — the stored validator is strict (`additionalProperties: false`) and refuses an invitation write that carries the new fields until it runs. `@softistx/janus-drizzle` adds nullable `invitations.revoked_by` and `invitations.resent_by` columns: **a migration is needed if you use invitations** (see the migrations guide, "To 0.19"). **A custom `InvitationStore` must store and answer `revokedBy` and `resentBy`** (the conformance case `invitations.update.actors` checks it). `@softistx/janus-graphql` passes the signed-in user as `by` in `resendInvitation` and `revokeInvitation`, and `JanusInvitation` gains the nullable `revokedBy` and `resentBy`. Fixes [#566](https://github.com/softistx/nxgt-janus/issues/566).

- [#591](https://github.com/softistx/nxgt-janus/pull/591) [`6b2b94c`](https://github.com/softistx/nxgt-janus/commit/6b2b94cc4192b875aac437233d5bba05c2eb066e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - An invitation can be issued by the system, with no inviter. `invitations.issue({ …, invitedBy: null })` stores and answers `invitedBy: null` (a first administrator created from a script has no user to be the inviter); `invitedBy` stays required, so leaving it out is still a type error and `INVITATION_INVALID` (`field: 'invitedBy'`), never a silent system issue. `Invitation.invitedBy`, `InvitationRecord.invitedBy` and the `invitedBy` of the invitation events are now `Id | null`: **code that reads them must handle `null`**, and **a custom `InvitationStore` must store and return `null`** (the conformance case `invitations.insert.system` checks it). `@softistx/janus-mongo` accepts `null` in its collection schema: **run `syncMongoInvitations` (or `syncAll`) before deploying**, or an insert with `invitedBy: null` fails the stored validator. `@softistx/janus-drizzle` drops `NOT NULL` from `invitations.invited_by`: **a migration is needed if you use invitations** (`ALTER TABLE "invitations" ALTER COLUMN "invited_by" DROP NOT NULL`, see the migrations guide, "To 0.19"). `@softistx/janus-graphql` makes `JanusInvitation.invitedBy` nullable (`ID`, was `ID!`); the `issueInvitation` mutation still records the signed-in user. `@softistx/janus-mail`: `mail.invitation(to, { inviter?, … })` takes no `inviter` for such an invitation, and the e-mail names no one: « Vous êtes invité à rejoindre {organization} » / "You are invited to join {organization}", in the subject, the HTML and the text; templates of your own are given `inviter` only when there is one. Fixes [#563](https://github.com/softistx/nxgt-janus/issues/563).

## 0.46.0

### Minor Changes

- [#570](https://github.com/softistx/nxgt-janus/pull/570) [`fd9bd79`](https://github.com/softistx/nxgt-janus/commit/fd9bd79b0ae1e640d5141bc57e46d57faaea995d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Invitations carry an opaque `ref` to the application's own record, and can be filtered, ordered and counted. `invitations.issue` takes `ref` (1 to 100 characters, kept as given, answered as `invitation.ref`, `null` when none); `invitations.list(scope, { status?, role?, ref?, order?: 'asc' | 'desc', limit?, after? })` filters on role and ref and pages newest first with `order: 'desc'`; `invitations.count(scope, { status?, role?, ref? })` answers how many match. The `InvitationStore` port gains optional, additive pieces: `InvitationRecord.ref`, `role`, `ref` and `order` on the page request, and an optional `countScopeInvitations` (the core pages through `listScopeInvitations` without it). `createMemoryInvitations` and the conformance suite cover them. `@softistx/janus-mongo` stores `ref` and adds the `scopeRef` index (`syncMongoInvitations` creates it; documents stored before read as `ref: null`). `@softistx/janus-drizzle` adds a nullable `invitations.ref` column and an `invitations_scope_ref_id` index: **a migration is needed if you use invitations** (see the migrations guide, "To 0.18"). **Upgrading `@softistx/janus-mongo`: run `syncMongoInvitations` (or `syncAll`) before deploying** — the stored validator is strict (`additionalProperties: false`) and refuses every invitation insert, `ref` or not, until it runs. **A custom `InvitationStore` must honour `role`, `ref` and `order` in `listScopeInvitations` and `countScopeInvitations`** (when it implements the latter); the conformance cases `invitations.list-filters` and `invitations.count` check it. Fixes [#560](https://github.com/softistx/nxgt-janus/issues/560).

## 0.45.0

### Minor Changes

- [#582](https://github.com/softistx/nxgt-janus/pull/582) [`61fea02`](https://github.com/softistx/nxgt-janus/commit/61fea02ea3be04ac9c163ff5d11a27b1f95fb629) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `invitations.beforeAccept`: a hook that runs when a code names a pending invitation, before anything is written, and can refuse by returning `false`. `accept` then throws `INVITATION_REFUSED` (403, `InvitationRefusedError`) and the invitation stays pending.
  
  An exhaustive switch over `JanusErrorCode` must handle the new `INVITATION_REFUSED` code (`@softistx/janus-telemetry` counts it as a refusal; `@softistx/janus-graphql` documents it on `acceptInvitation`).

### Patch Changes

- [#580](https://github.com/softistx/nxgt-janus/pull/580) [`97b157d`](https://github.com/softistx/nxgt-janus/commit/97b157d6f6971da03bfb65c4b80bc9668f7eec51) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `verifyEmail.proveFirst`, and the first proof by `magicLink.confirm`, `signInCode.confirm` and `verifyEmail.confirm` with `{ firstProof: true }`, also clear `user.avatar`, so the real owner of the address inherits no state of the unproved holder. `user.avatarRemoved` is sent with the `formerAvatarId`, so the application can delete the image.

## 0.44.0

### Minor Changes

- [#523](https://github.com/softistx/nxgt-janus/pull/523) [`fd7e81e`](https://github.com/softistx/nxgt-janus/commit/fd7e81e365752293e303f72db0501c0d56b3a9a6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add a `@softistx/janus/testing` subpath exporting `totpCode(secret, at?)`: the RFC 6238 code of a base32 secret at a moment, for tests that enroll and confirm a second factor.

- [#520](https://github.com/softistx/nxgt-janus/pull/520) [`c4a0c2d`](https://github.com/softistx/nxgt-janus/commit/c4a0c2dd3182a0e703ec8b191eb9f682b3b1f7af) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `parseSealingKeys(list, options?)`: reads the `"id:key,id:key"` form a key list takes in one environment variable into the `keys` of `secondFactor` (first seals, all open), refusing an empty list, a malformed entry, a duplicate id, a key that is not 32 bytes and, with `refuse`, a named development key. `janus()`: key-list errors no longer echo an id that looks like key material.

## 0.43.0

### Minor Changes

- [#489](https://github.com/softistx/nxgt-janus/pull/489) [`029d3d4`](https://github.com/softistx/nxgt-janus/commit/029d3d4848a603f43afedc3321c25557dcdecd04) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `auth.invitations.accept({ code, password?, device? })` accepts an invitation for the person who followed its link. It claims the invitation first, under its version, so of two concurrent accepts exactly one wins and the other is `INVITATION_INVALID`; then, by who holds the address: nobody, and the user `invitations.create` describes is created with their e-mail proved and `password` set; a user whose e-mail was never proved, and `verifyEmail.proveFirst` runs (their password and second factor are dropped, every session revoked) before `password` is set; a user whose e-mail is proved and who has a password, and they are left as they are, the password ignored, with nobody signed in (`status: 'signIn'`: send them to the sign-in page); a user whose e-mail is proved and who has no password (what a failed `setPassword` leaves), and the `password` given is set and they are signed in, so a retry can finish the first try. It then calls `onAccepted` and signs a new or newly proved user in as `signInProven` does: `signedIn` with the session token, or `secondFactor`. If anything fails before `onAccepted` returns, the claim is released and the invitation can be accepted again; a release that fails too is a `JANUS_INVITATION_RELEASE_FAILED` warning and the first error is the one thrown. A deactivated user, a login taken while the user is created (`LOGIN_TAKEN`), and a version that moves while the acceptor is recorded, are `INVITATION_INVALID` like any code that cannot be accepted, not `USER_INACTIVE` or `VERSION_CONFLICT`. `AcceptedInvitation` is the answer, and `invitation.accepted` joins the invitation events (never carrying the address or the code).
  
  New refusal `PASSWORD_REQUIRED` (400), with `PasswordRequiredError`: a password is needed (a new user, or an e-mail never proved) and none was given, with nothing written; an exhaustive switch over `JanusErrorCode` must handle it. `InvitationEventType` gains `'invitation.accepted'`, which an exhaustive switch must handle too.
  
  `janus({ invitations })` now refuses, at wiring and in the types, a user type that cannot accept one: it must sign in with a password whose login is its e-mail, `invitations.type` is required with several user types, and a `type` that is none of them is a compile error.
  
  `@softistx/janus-telemetry` classifies `PASSWORD_REQUIRED` as a refusal.

- [#487](https://github.com/softistx/nxgt-janus/pull/487) [`226ea08`](https://github.com/softistx/nxgt-janus/commit/226ea08337a823386492a6f7d9f3fab209d6176d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `janus({ invitations })` adds `auth.invitations`: `issue`, `resend`, `revoke`, `list` and `preview`. The block takes the store (`createMemoryInvitations()`), `type` (required with several user types), `lifetime` (`'7d'`), `maxPending`, `create`, `onAccepted` (read by `accept`, which follows) and `events`. `issue` answers `{ invitation, code }` once, a 32-byte code of which only the sha256 is stored. Issuing again for an address that has a pending invitation, lapsed or not, revokes it and makes a new one. `resend` gives a pending invitation a new code and lifetime; `revoke` takes it back; `list` pages one scope's invitations oldest first; `preview` reads the invitation a code names without spending it, narrowed to an `InvitationPreview` (`id`, `scope`, `email`, `name`, `role`, `locale`, `expiresAt`, and `needsPassword`, so the page can show its password field before it calls `accept`) since it is unauthenticated. `resend` of a lapsed invitation takes a place like an `issue`, so with `maxPending` set it is refused with `INVITATION_LIMIT` when the scope is full.
  
  Three new refusals: `INVITATION_INVALID` (400, `field`), `INVITATION_LIMIT` (409, `maxActive`) and `INVITATION_NOT_PENDING` (409), with `InvitationInvalidError`, `InvitationLimitError` and `InvitationNotPendingError`; an exhaustive switch over `JanusErrorCode` must handle them. `JanusError['field']` also names `scope`, `email`, `role`, `locale`, `invitedBy` and `code`. The events (`invitation.issued`, `invitation.resent`, `invitation.revoked`) go to the block's own listener and never carry the address or the code. `assertInvitationStore` checks a store's shape, as `assertApiKeyStore` does. `invitations` is a reserved user type name.
  
  `@softistx/janus-telemetry` classifies the new codes as refusals. `@softistx/janus-hono` and `@softistx/janus-graphql` carry `maxActive` on `INVITATION_LIMIT` and `field` on `INVITATION_INVALID`.

- [#483](https://github.com/softistx/nxgt-janus/pull/483) [`a6ab575`](https://github.com/softistx/nxgt-janus/commit/a6ab5752b373b1f2b300b0142f5161ceaa1fadd6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - An `InvitationStore` port for invitations into an organization, with an in-memory store, `createMemoryInvitations`, and its conformance suite, `describeInvitationStores`, from `@softistx/janus/conformance`. The store keeps one pending invitation per scope and address, finds an invitation by the hash of its code, and claims it under a version so that of concurrent claims exactly one wins.
  
  `StoreFailure` and `JanusErrorOptions` accept `slot: 'invitations'`. `StoreConflict.on` gains `'pending'` and the new code `INVITATION_PENDING` (409), thrown when a write would make an invitation pending while another pending one holds its scope and address: an exhaustive switch over `StoreConflict.on` or `JanusErrorCode` must handle the new members.
  
  `@softistx/janus-telemetry` classifies the new `INVITATION_PENDING` code as a refusal, like `VERSION_CONFLICT`.

## 0.42.0

### Minor Changes

- [#435](https://github.com/softistx/nxgt-janus/pull/435) [`519f5a7`](https://github.com/softistx/nxgt-janus/commit/519f5a74d99604830a7b7b5a8c5f596f50ee3946) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add passkeys as a second factor: `janus({ passkeys: { rpId, rpName, origins, verifier, userVerification?, freshWithin? } })` — refused by the types without `secondFactor` or a store with a `passkeys` slot — and `auth.<type>.passkeys` with `registrationOptions`, `register` (fresh), `list`, `rename` and `remove` (fresh). A passkey is registered only by a user whose TOTP is active. New events `user.passkeyAdded` and `user.passkeyRemoved`, new codes `PASSKEY_INVALID` (400) and `PASSKEY_TAKEN` (409) on `PasskeyError`, and `PASSKEY_LIMIT` (409) on `PasskeyLimitError` (10 passkeys per user by default), `tokens.passkeyRegistration` (`'5m'`), and the `Passkey`, `PasskeysApi` and `PasskeysConfig` types. Both events carry `passkey: { credentialId, name }`. Disabling a user's TOTP deletes their passkeys, one `user.passkeyRemoved` each. A `switch` over `UserEventType`, `JanusErrorCode` or `statusOf`'s codes must handle the new members.

- [#436](https://github.com/softistx/nxgt-janus/pull/436) [`79654ce`](https://github.com/softistx/nxgt-janus/commit/79654ce888d6ce6974d078055c69b476550d1753) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Answer a sign-in's second factor and a step-up with a passkey. `auth.<type>.secondFactor.confirmPasskey(challenge, assertion, options?)` finishes a sign-in that answered `SecondFactorRequired`, with the challenge's five attempts shared with `confirm` and `recover`, the same session opening and new-device handling. `SecondFactorRequired` gains, additively, `methods` (`['totp']`, or `['totp', 'passkey']` for a user who holds a passkey) and `passkeyOptions`, the WebAuthn assertion options when the user has passkeys. `auth.<type>.stepUp.request(user, { via: 'passkey' })` issues a step-up answered by `stepUp.confirmPasskey(request, challenge, assertion)`. The WebAuthn challenge is an HMAC of the token's secret per purpose: nothing new is stored. A counter of `0` is always accepted; a counter that did not move forward is refused and emits the new event `user.passkeyCloneSuspected` (with `passkey: { credentialId, name }`), the passkey staying active; a success updates the passkey's `counter`, `backedUp` and `lastUsedAt`. `confirmPasskey` and `via: 'passkey'` exist only when `janus()` is given `passkeys`. New types `PasskeySignInApi`, `StepUpPasskeyApi`, `StepUpByPasskey` and `SecondFactorMethod`. A `switch` over `UserEventType` must handle the new member. **Breaking for code that builds a `SecondFactorRequired`**: `methods` is a required field, so a test double or a custom producer constructing one must add it (`['totp']`); code that only reads a `SecondFactorRequired` is unaffected.
  
  With `userVerification: 'required'`, an assertion the verifier reports as not user-verified is now refused at sign-in and step-up, as at registration.

- [#430](https://github.com/softistx/nxgt-janus/pull/430) [`a1d3caf`](https://github.com/softistx/nxgt-janus/commit/a1d3caf90f182772792e0a0450739beaf68db5d0) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add a passkey store port and its conformance suite: an optional `stores.passkeys` slot (`PasskeyStore`, `PasskeyRecord`), a memory implementation in `createMemoryStores()`, a `passkeys` conformance group with its outage cases, and `deleteUserPasskeys` on user deletion.
  
  Add the `passkeyRegistration` token kind (`TokenKind`): the challenge of one passkey registration in progress.

- [#432](https://github.com/softistx/nxgt-janus/pull/432) [`f61b81a`](https://github.com/softistx/nxgt-janus/commit/f61b81aa10d32c0a5667b75757249338a2a68183) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add the `PasskeyVerifier` port that a WebAuthn library implements: the registration and authentication options, and the verification of what the browser answers, as a `PasskeyRegistration`, a `PasskeyAssertion` or a `PasskeyRefusal` with a closed `reason` (a response that does not verify is an answer, never a throw).

## 0.41.0

### Minor Changes

- [#414](https://github.com/softistx/nxgt-janus/pull/414) [`2c7cd4b`](https://github.com/softistx/nxgt-janus/commit/2c7cd4bda7b6450788edfe63b40adc22992eeaf9) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Export the device cookie: `deviceCookie(token, options?)` answers the `Set-Cookie` value, `deviceFromCookieHeader(header, options?)` reads the token from a `Cookie` header, with `DEVICE_COOKIE` and `DeviceCookieOptions`.
  
  `deviceCookie` throws a `RangeError` for a `maxAge` that is not finite, is negative or is above 34560000 (400 days), and a `TypeError` for a name, prefix or attribute a browser would refuse (an invalid name, a `__Secure-` or `__Host-` cookie without its required attributes, or `;`, CR or LF in an attribute).

## 0.40.0

### Minor Changes

- [#404](https://github.com/softistx/nxgt-janus/pull/404) [`4ad42ff`](https://github.com/softistx/nxgt-janus/commit/4ad42ffdc21b84b0a27254eef8d3e07ce0ef3233) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `CODE_INVALID` now says when the per-user app-code window frees: once the window shared by `secondFactor.regenerateRecoveryCodes` and `stepUp.confirm` with an authenticator code is spent, the error carries `reason: 'throttled'` and `retryAfter` (seconds), as `CREDENTIALS_INVALID` does, so a client can tell "wait N seconds" from "a new challenge helps". A step-up challenge whose own tries are spent keeps the error as before, with neither.

## 0.39.0

### Minor Changes

- [#392](https://github.com/softistx/nxgt-janus/pull/392) [`a123440`](https://github.com/softistx/nxgt-janus/commit/a123440b05f742b3ac56dbc20c07a8f62cef8a1f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `social.complete` takes an optional `purpose` (`'signIn'` or `'link'`) and refuses a flow of the other kind with the new code `FLOW_PURPOSE_MISMATCH` (`SocialError`, 400, `flowSpent: true`), before the provider is called and before any link or session. `start` and `link` answer the same kind of `flow` string and only `complete` told them apart, so an endpoint meant to finish a link could sign in a sign-in flow. Left out, either kind is accepted as before. A `switch` over `JanusErrorCode` must handle the new member. `janus-hono` treats it as a visitor's refusal (a `?socialError=` redirect), and `janus-telemetry` as a `refusal`. Fixes [#391](https://github.com/softistx/nxgt-janus/issues/391).

## 0.38.1

### Patch Changes

- [#384](https://github.com/softistx/nxgt-janus/pull/384) [`bc217b5`](https://github.com/softistx/nxgt-janus/commit/bc217b58b10f10df63a2a757ae2ceddbb2f4d1fd) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs and types tests name the `@softistx/*` packages (mongo, redis, drizzle, telemetry, mail and its transports) in place of the `@nxgt/*` ones they moved from. No code change.

## 0.38.0

### Minor Changes

- [#372](https://github.com/softistx/nxgt-janus/pull/372) [`e6431dc`](https://github.com/softistx/nxgt-janus/commit/e6431dc3ac7a161db229badedefb984047fb3944) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add social sign-in, link and unlink: `auth.social` (present when a user type configures `social`) with `start`, `link`, `complete`, `unlink`, `list` and the flow `cookie`, over a `SocialProvider` seam that does no HTTP in the core. A flow is a `socialFlow` token whose secret sits in an `HttpOnly`, `SameSite=Lax` cookie; `state`, `nonce` and the PKCE verifier derive from it. `complete` signs in a linked account, links a user matched by an e-mail both sides vouch for, or signs a stranger up (`social.signUp`, only on a type whose login is its e-mail, with the e-mail verified and no password); `unlink` refuses to remove a user's last way to sign in. New codes `FLOW_EXPIRED`, `FLOW_MISMATCH`, `RETURN_TO_INVALID`, `PROVIDER_ERROR` (502, added to `JanusErrorStatus`), `SOCIAL_PROVIDER_UNKNOWN`, `SIGN_UP_DISABLED`, `EMAIL_NOT_VERIFIED_FOR_LINK`, `SOCIAL_ACCOUNT_TAKEN` and `LAST_SIGN_IN_METHOD`, thrown as `SocialError`; new events `user.socialLinked` and `user.socialUnlinked` carry the provider, never the account id (15 event types). `janus()` throws a `TypeError` naming a type that configures `social` on stores without `socialLinks`, and `social` is a reserved user type name. `social.complete`'s `signedIn` and `secondFactor` answers carry `provider`. A `switch` over `JanusErrorCode`, `JanusErrorStatus` or `UserEventType` must now handle the new members. `returnTo` refuses an empty, `.` or `..` segment (`/.//evil.test` reads as `//evil.test` in a browser), and the check is exported as `isReturnTo(value)` for the code that redirects.

- [#370](https://github.com/softistx/nxgt-janus/pull/370) [`30d0805`](https://github.com/softistx/nxgt-janus/commit/30d080504ba4248849ec5c1e0096625db7a04459) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Store the accounts a user links to an external provider: the optional `JanusStores.socialLinks` slot, a `SocialLinkStore` of `SocialLinkRecord`s keyed by `(provider, accountId)`, with an atomic insert-if-absent that answers the holder's record. `createMemoryStores()` provides it, `assertStores` checks it when present, deleting a user deletes their links, and the conformance suite gains 8 cases for the slot, one for the new `socialFlow` token kind and 5 outage cases (77 in all). Adapters need no change to keep compiling; one that wants social sign-in implements the slot and lists `socialFlow` among its token kinds. The sign-in flows follow in a later release.

## 0.37.0

### Minor Changes

- [#367](https://github.com/softistx/nxgt-janus/pull/367) [`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Renamed from its @nxgt/ name; published to GitHub Packages (private).

## 0.36.0

### Minor Changes

- [#304](https://github.com/softistx/nxgt-janus/pull/304) [`f66234a`](https://github.com/softistx/nxgt-janus/commit/f66234a6d91a61d5fc08150d9b2fa24bc210885a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add the `ApiKeyStore` port for API keys, a separate opt-in port (`JanusStores` is untouched, so no adapter breaks): `ApiKeyRecord`, `ApiKeyStore`, `assertApiKeyStore()`, the in-memory `createMemoryApiKeys()`, and the conformance suite adapters run, `describeApiKeyStores` with its cases and `referenceApiKeyHarness` from `@nxgt/janus/conformance`. `StoreFailure.slot` also accepts `apiKeys`.

- [#307](https://github.com/softistx/nxgt-janus/pull/307) [`435a5ba`](https://github.com/softistx/nxgt-janus/commit/435a5ba6e076ccd9889f8480b67d40a192860b30) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept API keys on a request: `auth.authenticate(request, { type?, apiKey: true })` answers a `Principal` (narrow on `via`) and recognises a key-shaped bearer before any session — from `Authorization: Bearer` only: a key in the session cookie or `X-Session-Token` answers `null`, with `apiKey: true` too. A key authenticates while it is not revoked or lapsed and its user is active and of an allowed type; the token is compared by SHA-256 in constant time, nothing is renewed, `lastUsedAt` is written at most once per `lastUsedEvery`, and a key-store outage rejects with `STORE_FAILED`. Without `apiKey: true` the call is unchanged except that a key-shaped bearer answers `null`. `assertFresh` also takes a `Principal`: a key always throws `STEP_UP_REQUIRED` with `reason: 'apiKey'`. `apiKey: true` on an instance wired without `apiKeys` is a `TypeError`.

- [#306](https://github.com/softistx/nxgt-janus/pull/306) [`dc9854b`](https://github.com/softistx/nxgt-janus/commit/dc9854b70d3eb8277ccae5f7888261e521619bb5) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add API keys: `janus({ apiKeys: { store, prefix, lifetimes, maxActive?, freshWithin?, lastUsedEvery?, types?, revokeOnPasswordReset? } })` adds `auth.apiKeys` (absent from the type without the block) with `create(current, { name, lifetime })`, `list`, `revoke(id, { owner? })` and `revokeAll`. The token (`sl_<id>_<secret>`) is shown once and only its SHA-256 hash is stored; every key expires from the configured `lifetimes`; `create` needs a session fresh within `freshWithin` and refuses past `maxActive` standing keys. `resetPassword.confirm` now revokes the user's keys unless `revokeOnPasswordReset: false` (always when the link proved the e-mail), and so does every first proof of an e-mail (sign-in code, sign-in link, `verifyEmail` with `firstProof`, `proveFirst`); sessions, keys and links are each ended whatever the others do, and the first store failure is thrown. A session whose password was written after it proved who it is, or that ended meanwhile, cannot keep a key it just made: `create` revokes it and answers `STEP_UP_REQUIRED`. `create` refuses a user whose e-mail is not verified with `EMAIL_UNVERIFIED` when its type holds an e-mail (a username-login type is not asked; no option allows it); a key is accepted only from `Authorization: Bearer` (see `authenticate`). A user at `maxActive` is refused before anything is written, and a name holding a NUL or a lone surrogate is `API_KEY_INVALID`; `delete` removes them and `collectExpired()` collects the lapsed ones. If the revoke after a failed `create` fails too, a `JANUS_API_KEY_REVOKE_FAILED` process warning names it: the key may still stand, holding a `maxActive` slot, and nobody holds its token, so revoke it through `apiKeys.revoke`. Wiring mistakes are a `TypeError` naming `apiKeys.…`. Also exports `ApiKey`, `CreatedApiKey`, `ApiKeysApi`, `ApiKeysConfig`, `Principal`, `KeyAuthenticated`, `ApiKeyLimitError` and `ApiKeyInvalidError`.
  
  Breaking for an exhaustive switch over `JanusErrorCode`: two new codes, `API_KEY_LIMIT` (409, `maxActive`) and `API_KEY_INVALID` (400, `field`). Breaking for a hand-built `Authenticated<U>` (a test double): it gains `via: 'session'`, and `JanusError.reason` also admits `'apiKey'`. `apiKeys` is now a reserved user type name.

### Patch Changes

- [#310](https://github.com/softistx/nxgt-janus/pull/310) [`1eea0ed`](https://github.com/softistx/nxgt-janus/commit/1eea0edf2f8234de7953db37c3f83a97ce101671) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the API keys guide, errors and troubleshooting say what ends a key (first proofs, resets) and how `create` refuses; the API keys guide gains a vocabulary entry, the `authenticate` overload
  trap and the roadmap line; `@nxgt/janus-mongo` documents `apiKeys` in its
  duplicate-key entry, the unsynced `apiKeys` collection and the five
  collections `syncAll` creates.

## 0.35.0

### Minor Changes

- [#294](https://github.com/softistx/nxgt-janus/pull/294) [`c4f25d3`](https://github.com/softistx/nxgt-janus/commit/c4f25d32bbf0687d948682d5d30dcbb4f22a1221) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `signOutEverywhere(user, { except, issuedBefore })` takes an `issuedBefore: Date` that ends only the sessions created strictly before it, so a late retry after a credential change spares the sessions opened since. The `SessionStore.revokeUserSessions` port takes it as an optional fourth argument (`issuedBefore?: Date`); the memory, Mongo, Drizzle and Redis stores implement it and the conformance suite checks it. A custom store that ignores the argument would end every session: add the `createdAt < issuedBefore` condition.

## 0.34.0

### Minor Changes

- [#291](https://github.com/softistx/nxgt-janus/pull/291) [`9981a1a`](https://github.com/softistx/nxgt-janus/commit/9981a1a52af54eb5ac9e09d88367bccba7a7e118) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Verify the e-mail at sign-up without revealing taken addresses ([#290](https://github.com/softistx/nxgt-janus/issues/290)). `password.requireVerifiedEmail` refuses a correct password on an unverified address with the new `EMAIL_UNVERIFIED` code (`EmailUnverifiedError`, 403) and opens no session. `signUp.prepare(input)`, on a type whose login is its e-mail, validates the fields and the password policy and counts the attempt per address in the request; its `send()` answers `{ status: 'created', user, issued }` (verification token, no session) or `{ status: 'taken', user }`. `verifyEmail.prepare(email)` counts an anonymous resend per address. `signUp` itself is unchanged. An exhaustive switch over `JanusErrorCode` must now handle `EMAIL_UNVERIFIED`.

## 0.33.0

### Minor Changes

- [#281](https://github.com/softistx/nxgt-janus/pull/281) [`082162c`](https://github.com/softistx/nxgt-janus/commit/082162c2446a5930db18696b5c9e5183a3749846) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `user.passwordChanged` carries `first: boolean`: `true` when the user had no password before (`setPassword` on an account created without a credential), `false` for a change and for a first proof that dropped a password. A listener that sends a "your password was changed" notice skips it when `first` is `true` (fixes [#280](https://github.com/softistx/nxgt-janus/issues/280)).

## 0.32.0

### Minor Changes

- [#277](https://github.com/softistx/nxgt-janus/pull/277) [`37f7928`](https://github.com/softistx/nxgt-janus/commit/37f79283a83abdd483e2e8b23e6211d1c3a17d6b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `access.holders` has a bounded cost per page when `matches` keeps few holders. A call looks at most `scanLimit` holders (500 when absent, or `Infinity` to opt out); once that is spent it answers the holders kept so far, possibly none, with a `nextCursor` to resume from, so a page may hold fewer than `first` and only a `null` `nextCursor` marks the last one. The new `matchesMany(holders) => boolean[]` is the batched predicate: it is called with up to 100 holders at a time, so a caller reads a page's users in one query; it excludes `matches`. A relation of more than 500 holders whose filter keeps few of them used to be scanned whole in one call and now needs several, following `nextCursor` (fixes [#276](https://github.com/softistx/nxgt-janus/issues/276)).

## 0.31.0

### Minor Changes

- [#275](https://github.com/softistx/nxgt-janus/pull/275) [`4399268`](https://github.com/softistx/nxgt-janus/commit/43992681462f21aa54f26016e68dd955cbefe06e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `verifyEmail.confirm(token, { firstProof: true })` makes the verification link a first proof of the address, on a type and at the root of several: for an e-mail never proved it drops the password and the second factor set before the proof, revokes every session and spends the reset links and challenges, as `magicLink.confirm`, `signInCode.confirm` and `verifyEmail.proveFirst` do, so someone who signed up with an address they do not own no longer keeps access once its holder follows the link. It sends `user.emailVerified`, then `user.passwordChanged` and `user.secondFactorDisabled` when they apply. An already proved address is confirmed as before. Without the option nothing changes (opt-in); `VerifyEmailOptions` is exported as a type.

## 0.30.0

### Minor Changes

- [#270](https://github.com/softistx/nxgt-janus/pull/270) [`689e0ce`](https://github.com/softistx/nxgt-janus/commit/689e0ce3ab57d3dfc3a9e0f08dd6aad8ebdf44f6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `access.holders(object, relation, { first, after, search, matches })` lists the single entities holding a relation on an object, by cursor pages ordered by type then id, optionally filtered by a text their id contains or by a predicate (for the holder's email or name, read from the user store). The `RelationStore` port gains an optional `findHolders(request)`, so a store without it keeps working: the core pages `findEntities` in memory. `createMongoRelations` and `createDrizzleRelations` implement it in the database, the reference store implements it, and the relation conformance suite checks it when present. `HolderPageRequest`, `holderCursor`, `readHolderCursor`, `pageOfHolders` and `idMatches` are exported from `@nxgt/janus/permissions` for adapter authors.

## 0.29.2

### Patch Changes

- [#266](https://github.com/softistx/nxgt-janus/pull/266) [`ad9e25c`](https://github.com/softistx/nxgt-janus/commit/ad9e25c14d89cb37561a44cd216fc8dbe4c46eef) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `scryptHasher()` and `bunHasher()` now cap how many hashes and verifies run at once. A burst of failed sign-ins used to allocate about 128 MiB (scrypt) or 64 MiB (argon2id) per call with no bound, enough to take an API to gigabytes of memory. The cap is `{ concurrency }`, an integer from 1 to 64, defaulting to 2 for `scryptHasher()` and 4 for `bunHasher()` (about 256 MiB per hasher instance; a `hasher` and the `verifiers` beside it each have their own cap); calls past it wait their turn. Hash formats, parameters and `needsRehash` are unchanged.

## 0.29.1

### Patch Changes

- [#263](https://github.com/softistx/nxgt-janus/pull/263) [`c5b5b59`](https://github.com/softistx/nxgt-janus/commit/c5b5b59ffe2cdc0c871446c99ec3f9fb82e88e11) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The avatars guide now follows the published `@nxgt/image` 0.1.0: `bindImageStore` comes from `@nxgt/image/s3` and takes a `@nxgt/s3` bucket bound with `bindBucket`, keyed by a fresh `imageId` per upload.

## 0.29.0

### Minor Changes

- [#258](https://github.com/softistx/nxgt-janus/pull/258) [`a88acf0`](https://github.com/softistx/nxgt-janus/commit/a88acf0f4e364f413a2b3ad0ae1d11494ffb0241) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Write a user's avatar: `auth.<type>.avatar.set(user, { id }, { ifVersion? })` and `avatar.remove(user, { ifVersion? })` (on the root, `auth.avatar.set`, with several user types, finding the type from the user's record). Janus stores only the id your application chose; upload the image to your own storage first, under a fresh id such as `crypto.randomUUID()`, then call `set`. The user comes back with `user.avatar`.
  
  - `set` refuses an id that is not a non-empty string of at most 512 characters that every store can keep, with the new `AVATAR_ID_INVALID` (400, `AvatarIdInvalidError`), before reading anything. Setting the id the user already has, or removing an absent avatar, writes and sends nothing.
  - Two new user events, `user.avatarChanged` and `user.avatarRemoved`, carry `formerAvatarId`: the id of the image the write let go, which is how your listener deletes it from storage. `UserEventType` gains both, so a `switch` on `event.type` that was exhaustive needs two cases. `formerAvatarId` stays in the process that wrote the event, as `formerEmail` does.
  - `avatar` can no longer name a user type (a compile error, and a `TypeError` for a JavaScript caller).
  - These are server-side methods with no access or freshness check, like `update`: whether a request may change an avatar is the application's to decide.
  
  **`@nxgt/janus-webhooks`** and **`@nxgt/janus-webhooks-redis`** accept the two new event types (`webhooks({ endpoints })` posts them to endpoints whose `types` include them, all of them when `types` is absent, and a queue reads them back). **Upgrade every receiver's `@nxgt/janus-webhooks` before the sender**: an older `verifyWebhook` answers `null` for a type it does not know, and a 0.5.x queue process fails a claim of one with `STORE_FAILED`. Give an endpoint the `types` it knows until then.
  
  **`@nxgt/janus-telemetry`** writes `janus.avatar.set` and `janus.avatar.removed` with the `user.id` and `janus.user.type` (the root form's too), never the avatar id.
  
  **`@nxgt/janus-hono`** only recognises the new `AVATAR_ID_INVALID` code in its tests and docs: it answers 400 `{ code }`.

- [#257](https://github.com/softistx/nxgt-janus/pull/257) [`a953d84`](https://github.com/softistx/nxgt-janus/commit/a953d845ff61140be80af7fd3eb805876f1e1b38) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A user record gains an `avatar` slot: `{ id, updatedAt } | null`, patched like `secondFactor` (absent keeps it, a value replaces it whole, `null` removes it). `@nxgt/janus` exports `AvatarRecord`, the app-facing `User` carries `avatar`, `avatar` joins the reserved field names (a schema declaring it is refused), the memory store keeps it, and the conformance suite gains `users.avatarSlot`. `avatar.set` and `avatar.remove` write it (see the operations changeset), and a user nobody has set an avatar for reads `avatar: null`.
  
  A store written for the port must now round-trip `avatar`, and the new case checks it.
  
  - **`@nxgt/janus-mongo`**: run `syncMongoStores(db)` before deploying, since the `users` validator is strict and must admit `avatar`. Until it has run, only a write that sets an avatar fails, with `STORE_FAILED` caused by `Document failed validation`; sign-up and every other write pass. A document without the field reads as `avatar: null`; no document is rewritten.
  - **`@nxgt/janus-drizzle`**: a migration is required. `users` gains the nullable columns `avatar_id` and `avatar_updated_at` and the check `users_avatar_whole` (both or neither); generate it with `drizzle-kit generate`, or apply the SQL in the migrations guide. Deployed before it, queries on `users` fail with `STORE_FAILED`.
  
  **Breaking: `avatar` is now a reserved name.** `avatar` is a reserved field name, and, once `avatar.set` and `avatar.remove` ship (see the operations changeset), a reserved user type name. A schema that declares an `avatar` field no longer compiles, a request carrying one is refused `USER_INVALID`, and the `fields.avatar` already stored for existing users stops being read: `user.avatar` is now janus's own answer. Rename the schema field and move the stored values **before** deploying, and upgrade `@nxgt/janus` and its store adapter in the same deploy (an older adapter returns no avatar slot).
  
  ```js
  // MongoDB
  db.users.updateMany(
    { 'fields.avatar': { $exists: true } },
    { $rename: { 'fields.avatar': 'fields.photoUrl' } },
  );
  ```
  
  ```sql
  -- PostgreSQL, @nxgt/janus-drizzle: the fields live in the jsonb column "users"."fields"
  UPDATE "users"
  SET "fields" = ("fields" - 'avatar') || jsonb_build_object('photoUrl', "fields" -> 'avatar')
  WHERE jsonb_exists("fields", 'avatar');
  ```
  
  The move overwrites a target key a row already holds: pick a name no row uses, or check first.

## 0.28.0

### Minor Changes

- [#252](https://github.com/softistx/nxgt-janus/pull/252) [`ba8ac81`](https://github.com/softistx/nxgt-janus/commit/ba8ac81c6f8149b0063541172c994ed5e5990b91) Thanks [@SteveGT96](https://github.com/SteveGT96)! - An instance with several user types now answers `verifyEmail.confirm(token)` and `resetPassword.confirm(token, password)` at its root, for the page a verification or reset link opens when it does not know the user's type, as it already does for `changeEmail.confirm`. The token is spent, the user is found by id whatever their type, and the link is confirmed under that type: the same write, events and refusals as the type's own `confirm`, with the user answered typed as the union of the types that can (`verifyEmail`: those with an e-mail; `resetPassword`: those with a password and an e-mail). `send`, `proveFirst`, `request` and `prepare` stay on each type. A type's own `confirm` is unchanged: a token issued to a user of another type is `TOKEN_UNKNOWN` there, and it is spent, so with several types an anonymous page calls the root one. **The root reset checks the password against the strictest `minLength`** among the types with a password — a password type with no e-mail counts too, since the root cannot tell; it can never be reset, but its rule still applies at the root — before it spends the link: a refused password never costs the visitor their link, and a type with a more lenient rule sees the stricter one at the root only. `PASSWORD_TOO_SHORT` there reports that `minLength` and the `userType` that set it. A user type may no longer be named `verifyEmail` or `resetPassword`. The new `AnyTypeVerifyEmailApi` and `AnyTypeResetPasswordApi` type the root methods.

## 0.27.0

### Minor Changes

- [#241](https://github.com/softistx/nxgt-janus/pull/241) [`9783db4`](https://github.com/softistx/nxgt-janus/commit/9783db4f9f68585f45821ce7013aa65d4c4ab5dc) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `changePassword` now counts in the sign-in throttle of the user's login, the one `signIn` counts in, so a caller holding a session can no longer try current passwords without limit. Each call is one more password tried at the login, counted before `current` is compared (a user with no password included, so the answer does not tell them apart), and past the limit (ten per 15 minutes by default) it answers `CREDENTIALS_INVALID` with `reason: 'throttled'` and `retryAfter`, the right current password included, comparing and writing nothing. A change that is written restarts the count, as a sign-in that opens a session does. A user with no login string, or `signIn: { throttle: false }`, counts nothing; a store that cannot count throws `STORE_FAILED`.
  
  For an application: the budget is one per account, so wrong current passwords now count toward the login's sign-in throttle and can make `signIn` answer `throttled`, and wrong sign-ins can make `changePassword` answer it. Answer `changePassword`'s `CREDENTIALS_INVALID` with `retryAfter` as you do `signIn`'s. A test that tries more than ten wrong current passwords over a `fixedClock` is throttled: advance the clock, or wire `signIn: { throttle: false }`.

## 0.26.0

### Minor Changes

- [#240](https://github.com/softistx/nxgt-janus/pull/240) [`1795b95`](https://github.com/softistx/nxgt-janus/commit/1795b952cc3070c72034ca8aedb7457c45888fde) Thanks [@SteveGT96](https://github.com/SteveGT96)! - An instance with several user types now answers `changeEmail.confirm(token)` at its root, for the page a change-of-address link opens when it does not know the user's type. The token is spent, the user is found by id whatever their type, and the change is confirmed under that type: the same write, events and refusals as the type's own `confirm`, with the user answered typed as the union of the types that have an e-mail. Only types with an e-mail make it appear; `send` stays on each type. A type's own `changeEmail.confirm` is unchanged: a token issued to a user of another type is `TOKEN_UNKNOWN` there, and it is spent, so with several types an anonymous page calls the root one. A user type may no longer be named `changeEmail`. The new `AnyTypeChangeEmailApi` types the root method.

## 0.25.0

### Minor Changes

- [#234](https://github.com/softistx/nxgt-janus/pull/234) [`edabeb3`](https://github.com/softistx/nxgt-janus/commit/edabeb310e1e944c0f555979d5f119302f35618b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `collectExpired()` now collects lapsed one-time tokens as well as lapsed sessions, and answers how many in all. It runs whichever of `sessions.deleteExpiredSessions` and the new optional `tokens.deleteExpiredTokens` the stores implement, and rejects with `UNSUPPORTED` only when neither does. The tokens include the sign-in and mail throttles' counts, which a database with no TTL kept for ever. A token is deleted once its `expiresAt` is at or before now, spent or not; one that has not lapsed is never deleted, so a throttle keeps counting and a link still redeems until its time is up.
  
  For an adapter author: `deleteExpiredTokens(before)` is optional on `TokenStore`, and a store with its own expiry (a TTL index, a key TTL) leaves it out. `createMemoryStores()` implements it, `assertStores` reports `collectExpiredTokens`, and the conformance suite gains `tokens.deleteExpired` and `outage.deleteExpiredTokens`, skipped with their reason for a store without the method.
  
  For an application: once a lapsed token is collected, its link answers `TOKEN_UNKNOWN` instead of `TOKEN_EXPIRED` or `TOKEN_SPENT`. A custom tokens store needs `deleteExpiredTokens` for `collectExpired()` to reach it.

## 0.24.0

### Minor Changes

- [#229](https://github.com/softistx/nxgt-janus/pull/229) [`7e3bfc8`](https://github.com/softistx/nxgt-janus/commit/7e3bfc837dc8586a41f7630dc98fd48ee199622f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `findOrCreate(key, input)` to every user type with a login or an e-mail: it answers `{ user, created }`, finding the holder of the key (the login on a type with a password, the e-mail on one without, normalised as `findByLogin` and `findByEmail` do) or, when nobody holds it, calling `input()` and creating the user exactly as `create` does. A key that is not a string is `USER_INVALID` before `input()` runs. `input` may refuse before any write by throwing, and must name the key or the call is `USER_INVALID`; a write that loses a race to another creation reads the key once more and answers the winner with `created: false`, rethrowing `LOGIN_TAKEN` only when nobody is found. It is the accept step of an invitation in one call, server-side only, typed by the new `FindOrCreateApi`.

- [#227](https://github.com/softistx/nxgt-janus/pull/227) [`04f378c`](https://github.com/softistx/nxgt-janus/commit/04f378c37a55d6b6c9609aab4394e749c6950be2) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `verifyEmail.proveFirst` retries once when a write lands between its read and the proof (`VERSION_CONFLICT`), instead of failing at once: it reads the user again, answers `{ proved: false }` when that write proved the e-mail, and proves under the new version otherwise. It still throws `VERSION_CONFLICT`, with nothing proved, when the e-mail address changed meanwhile (the proof the caller holds is for the address it read) or when the retry conflicts too, and `USER_INACTIVE` when the user was deactivated between the attempts. Running the proof twice is harmless: the first attempt writes and sends nothing. A caller that retried by hand on `VERSION_CONFLICT` can keep doing so; one that treated it as a failure of the first write now sees it far less often. Given a `User` (an object carrying the type's e-mail field), `proveFirst` also compares that address, normalised as e-mails are, with the one it reads, on the first read and on the retry read: a stale `User` whose address changed is `VERSION_CONFLICT` with nothing proved. Given a bare id, or an object without the e-mail field, it proves the current address.

- [#228](https://github.com/softistx/nxgt-janus/pull/228) [`311c80d`](https://github.com/softistx/nxgt-janus/commit/311c80db5875e9e878dfff946b71deac6bf58b16) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `replace(object, relation, subjects)` to `permissions()`: it makes `subjects` the only holders of a relation on an object, reading the current holders and writing the difference in one `write` (none when nothing changes), and answers `{ added, removed }`, the `RelationTuple[]` added and the `RelationTuple[]` removed. The subjects are typed and checked exactly as `grant()`'s, so a refusal anywhere in the list writes nothing; `[]` removes every holder, duplicates count once, and a subject set is not its entity. Two concurrent calls on the same object and relation are not serialised and can leave the union of both adds. The `RelationStore` port is unchanged, but `replace` reads every holder of the relation through `findEntities` and `findSubjectSets`, so an adapter must answer them all and never cap.

## 0.23.1

### Patch Changes

- [#224](https://github.com/softistx/nxgt-janus/pull/224) [`208ecd1`](https://github.com/softistx/nxgt-janus/commit/208ecd12f8a00575fcde53e87e83b871994ae799) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The docs name `@nxgt/janus-mail` 0.10.0's `mail.changeEmail(issued, to)` as the e-mail of `changeEmail.send`'s link, where they said to send it with your own mailer.

## 0.23.0

### Minor Changes

- [#219](https://github.com/softistx/nxgt-janus/pull/219) [`349664c`](https://github.com/softistx/nxgt-janus/commit/349664c16b994a4957ad2e37580b67fd0f2cb22d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `auth.<type>.changeEmail` moves a user to a new, proved e-mail address. `send(user, email)` validates the address as `update` would (`USER_INVALID`), issues a link's token for it — answered as `{ token, email, expiresAt }`, `email` being the new address to send it to — and spends the user's earlier links; `confirm(token)` moves the user there, marks it verified and keeps the password, the second factor and the sessions. Whether another user holds the address is not asked at `send` (it would tell who has an account): `confirm` answers `LOGIN_TAKEN` from the store's own constraint, with the token already spent. An `update` that moves the e-mail spends the pending links (`TOKEN_SPENT`), so moving back revives none; a link whose address was changed outside janus is `TOKEN_STALE`. `send` refuses the user's current address, once normalised, with `USER_INVALID` (a refusal spends nothing); it is throttled per new address and per user (`MAIL_THROTTLED`, carrying the user's id), a link lives `'1h'` (`tokens.changeEmail`), and `confirm` sends `user.emailChanged` with `formerEmail` — so the former address can be told — then `user.emailVerified`.
  
  **Run the adapter's change first**: the `changeEmail` token kind needs janus-drizzle's migration (0.8) and janus-mongo's `syncMongoAdapter` (0.9), or every `send` is `STORE_FAILED`. **Gate `send`** behind a fresh sign-in (`assertFresh`) or a step-up: whoever changes the e-mail takes over password resets. Confirm from a `POST`, never from the link's `GET`. Documented in the e-mail flows guide, with a Hono route. `@nxgt/janus-mail` has no template for the link yet: send it to the new address with your own mailer.

- [#218](https://github.com/softistx/nxgt-janus/pull/218) [`edbd4f3`](https://github.com/softistx/nxgt-janus/commit/edbd4f3b5a2faed9e2ee8a59ead8910b4b9031ff) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Adapters: a store that lists the token kinds must list `changeEmail` before this release is used with it** — a breaking change for an adapter you wrote (`TokenKind` gained a member, and a `Record<TokenKind, …>` of yours no longer compiles). `TokenKind` gains `changeEmail`, the token of a link sent to a user's new address. A store that lists the kinds — a `CHECK`, a validator's enum — has to list it, which the conformance suite proves with `tokens.everyKind`, and a new case, `tokens.changeEmailKind` (59 cases), holds that a change and a verification are neither counted, spent nor answered as one another. For a `changeEmail` token, `address` is the new address and `codeHash` the address it replaces, keyed by the token's secret: `TokenRecord.codeHash` documents it.

## 0.22.1

### Patch Changes

- [#211](https://github.com/softistx/nxgt-janus/pull/211) [`01867bc`](https://github.com/softistx/nxgt-janus/commit/01867bc438ec82cdcf867ab755a2af72874346bc) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept TypeScript 7 as well as 6: the `typescript` peer is `^6.0.3 || ^7.0.0`. The packages use TypeScript for its type-level API only, and the type tests, including every compile-time refusal, pass under 7.0.2.

## 0.22.0

### Minor Changes

- [#209](https://github.com/softistx/nxgt-janus/pull/209) [`8d9256d`](https://github.com/softistx/nxgt-janus/commit/8d9256dc52bf0c4dd5d489cad37c469cdd7ba812) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Proving an e-mail on the application's own proof: `auth.<type>.verifyEmail.proveFirst(user)`.** On a user whose e-mail was never proved, it applies exactly what `magicLink.confirm` and `signInCode.confirm` apply to such an e-mail: in one write it marks the e-mail verified and drops the password and the second factor (active or waiting, with its recovery codes); it revokes every session and spends the reset links and second-factor challenges, before the write and after it; and it sends `user.emailVerified`, then `user.passwordChanged` and `user.secondFactorDisabled` when it dropped them. It answers `{ user, proved: true }`. On an e-mail already proved it does nothing and answers `{ user, proved: false }`. It sends no e-mail, issues no token and counts in neither throttle. An inactive user is `USER_INACTIVE`; a malformed, unknown or other-type id is `NOT_FOUND`, as for `signInProven`; a user written between its read and its write is `VERSION_CONFLICT`; an outage is `STORE_FAILED`. On every type with an e-mail.
  
  `signInProven` proves no e-mail, so an invitation accepted with it alone left a password or a second factor that somebody who signed up with the invited address had set. **Accept an invitation in this order**: `findByEmail` (or `create`), `verifyEmail.proveFirst`, `setPassword` on a type with a password, then `signInProven` — `proveFirst` drops the password and revokes every session, so after `setPassword` it erases the new password, and after `signInProven` it revokes the new session. **Privileged**: call it only after your server verified its own proof of the inbox, on the user that proof names — never with an id a request supplied. `@nxgt/janus`: new type `FirstProof<U>`; three new compile-time refusals (169 in all).
  
  `@nxgt/janus-telemetry`: `verifyEmail.proveFirst` is traced as `janus.<type>.verifyEmail.proveFirst` with the `user.id` it proved, and writes `janus.email.verified` marked `janus.email.proveFirst: true` when it proved — never the address. Needs `@nxgt/janus` 0.22 for the new flow.

## 0.21.0

### Minor Changes

- [#207](https://github.com/softistx/nxgt-janus/pull/207) [`d450195`](https://github.com/softistx/nxgt-janus/commit/d450195141da06ffb138dd74159ee2865bdd7369) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `auth.<type>.findByEmail(email)` answers the user of the type holding the address, or `null`, on every type with an e-mail — a type with no password included, which has no `findByLogin`. The address is normalised and compared as the e-mail flows do, whatever the type's login; a value that is no address (not a string, empty once trimmed, or holding a NUL or a lone surrogate) is nobody's, without asking the store; an outage is `STORE_FAILED`. It counts nothing in the mail or the sign-in throttle, issues nothing and writes nothing: the lookup an invitation needs before `signInProven`. Server-side only — it tells whether an account exists. `FindByEmailApi` is exported.

## 0.20.0

### Minor Changes

- [#204](https://github.com/softistx/nxgt-janus/pull/204) [`e064597`](https://github.com/softistx/nxgt-janus/commit/e0645973a37b64ddd47aa4540fd195172888f9b6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **E-mail requests in two steps: `prepare`, then `send()`.** `magicLink.prepare(email)`, `signInCode.prepare(email)` and `resetPassword.prepare(email)` validate the input as `request` does, normalise the address and count it against the mail throttle — `MailThrottledError` (`MAIL_THROTTLED`, `retryAfter`) past the limit — and **look nobody up**: the same store calls for any address, none with `mail: { throttle: false }`. `send()` on the answer does the rest of `request` — the lookup, the token issued, the earlier ones spent — and answers what `request` answers, `null` for nobody, **without counting again**. It runs once: a second call, or one after a `send()` that failed, is a `TypeError` (`magicLink.prepare(…).send: already called — a prepared request sends once; call magicLink.prepare again for another`), so each `prepare` permits exactly one issue and nothing a caller passes skips the count. An application that runs `request` in the background, so its time does not tell an account from nobody, can now answer `MAIL_THROTTLED` in the visitor's request and send in the background.
  
  `@nxgt/janus`: `signInCode.prepare` also answers the `challenge`, minted before the lookup, so the visitor's cookie is set whoever holds the address and no decoy is needed; `send()` issues the code under it. New types `PreparedRequest<Issued>` (`{ send() }`, for a link and a reset) and `PreparedCode<U>` (`{ challenge, send() }`). `request(email)` is unchanged; it is now `prepare`, then `send()`. `verifyEmail.send` and `stepUp.request` have no `prepare`: they are counted per user, for a user the application already holds, so their time tells nothing about who has an account. Five new compile-time refusals (160 in all).
  
  `@nxgt/janus-telemetry`: `prepare` is traced like any flow and writes `janus.mail.throttled` (`janus.mail.flow: magicLink.prepare`) past its limit; the `send()` of what it answers is traced as `janus.<type>.magicLink.prepare.send` and writes `janus.magicLink.sent` or `janus.signInCode.sent`, as `request` does. Needs `@nxgt/janus` 0.20 for the new flows.
  
  `@nxgt/janus-hono` and `@nxgt/janus-graphql`: docs only — the routes guide's code, link and reset routes, and the errors guide's mutation, use `prepare` in the request and `send()` after the answer.

- [#206](https://github.com/softistx/nxgt-janus/pull/206) [`9629708`](https://github.com/softistx/nxgt-janus/commit/962970815238b4e6684256c9e891b2e662d76b68) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Signing in on the application's own proof: `auth.<type>.signInProven(user, { device? })`.** For a user the application proved by its own means — an invitation token it issued and the person followed, a channel of its own — with no password, code or link. It finishes as every sign-in does and answers the same `SignedIn | SecondFactorRequired` union: an active second factor answers a challenge for `secondFactor.confirm`, a `device` answers `newDevice` and `deviceToken` and sends `user.newDeviceSignedIn` for a new one, and an inactive user is `USER_INACTIVE`. A malformed id, an unknown one, a deleted user or a user of another type is `NOT_FOUND`, as for `get`. It sends no e-mail, issues no token, counts in neither the mail nor the sign-in throttle, and spends nothing: links and codes already sent still work. It proves no e-mail.
  
  **Privileged**: janus checks no credential, so call it only after your server verified its proof, with the id from that proof's record — never with an id a request supplied. It replaces `magicLink.request` + `confirm` for accepting an invitation, which since 0.18 counted against the mail throttle per address: five anonymous requests for the invitee's address made the acceptance answer 429. `@nxgt/janus`: new type `ProvenSignInApi<U, Answer>`, on every user type; three new compile-time refusals (163 in all).
  
  `@nxgt/janus-telemetry`: `signInProven` is traced as `janus.<type>.signInProven` with `janus.signIn.status`, and writes `janus.signIn`, `janus.signIn.refused` or `janus.signIn.secondFactor` like the other sign-ins, marked `janus.signIn.proven: true`. Needs `@nxgt/janus` 0.20 for the new flow.

## 0.19.0

### Minor Changes

- [#202](https://github.com/softistx/nxgt-janus/pull/202) [`3a4ecaa`](https://github.com/softistx/nxgt-janus/commit/3a4ecaada09a5063c9c803bab383f9c8d2fcb5e3) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **`findMany(ids)` on every user type: several users by id, in one query.** `auth.staff.findMany(ids: readonly string[]): Promise<User[]>` answers the users of that type **in the order the ids were given**, each once — a repeated id at its first place. An id `find` answers `null` for — malformed, unknown, or held by a user of another type — is **left out**, never an error, so the answer may be shorter than `ids`: match by `user.id`, never by position. An empty list answers `[]` without reaching the store; any length is read, 100 ids per query, one query after another. A failure is `STORE_FAILED`, never a shorter list; something other than an array is a bare `TypeError`. For a list of rows, where one `find` per row would fill the connection pool.
  
  `@nxgt/janus`: **the users store gains an optional method, `findUsers(ids)`**, the second optional capability after `sessions.deleteExpiredSessions`. It answers the users holding the ids, whatever their type, in any order, and leaves out an id nobody holds; the core calls it with 1 to 100 distinct, well-formed ids. **A store without it keeps working**: `findMany` reads with `findUser` instead, ten at a time. `StoreCapabilities` gains `findUsers`, and `janus()` refuses a `findUsers` that is present but not a function. The reference store implements it. `@nxgt/janus/conformance` gains `users.findUsers`, `users.findUsersNone` and `outage.findUsers`, skipped with their reason for a store that lacks the method; a case's `needs` may now name several things (`['faults', 'findUsers']`), and the new `CaseNeed` type names what it may hold. An adapter that reads `ConformanceCase.needs` as a single string should read it as one or a list. Three new compile-time refusals (155 in all).
  
  `@nxgt/janus-drizzle` and `@nxgt/janus-mongo` implement `users.findUsers` in one statement — `inArray` on the users' id, and `$in` on `_id`. `@nxgt/janus-webhooks`: its copy of the conformance suite's `describeSuite` reads a case needing several things, as `@nxgt/janus`'s does; no change to its suite.

## 0.18.0

### Minor Changes

- [#198](https://github.com/softistx/nxgt-janus/pull/198) [`62a838f`](https://github.com/softistx/nxgt-janus/commit/62a838fe2bbb25743c556c80e7c3bd4bc8a49232) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Behaviour change — the requests that hand out something to e-mail are now throttled, on by default.** Past five requests of one flow in a 10-minute window, `magicLink.request`, `signInCode.request` and `resetPassword.request` — counted **per address**, normalised, whatever the user type — and `verifyEmail.send` and a `stepUp.request` that e-mails a code — counted **per user** — throw `MailThrottledError`, code `MAIL_THROTTLED` (`statusOf` → 429), with `retryAfter`, the seconds until the next window, and **issue nothing**: no token, code or challenge is minted, and **nothing is spent — the last link or code sent still works**, whoever asked for it, so somebody asking for an address in a loop cannot lock its owner out: the owner's last e-mail confirms. The default window, `'10m'`, is no longer than the shortest default token lifetime (`signInCode` and `stepUp`), so under the default lifetimes the last one sent outlives the refusal; a window longer than a lifetime you set leaves a gap. Each flow counts on its own. An address nobody holds is counted before anything is looked up and refused alike past the limit — under it, it still answers `null` — so being throttled never tells who has an account. A step-up confirmed with the app sends nothing and is not counted. Nothing locks: the next window answers again. The message is `<call>: too many e-mails asked for this address — the last one sent still works; use it, or wait for the next window` (or `… for this user — …`): tell the visitor to use the last e-mail they received. One client asking for many addresses is not counted — janus never sees an IP — so keep a per-client ceiling of your own: `@nxgt/redis` 0.5.0 and later has `defineRateLimit` and `bindRateLimit`, whose `enforce()` throws `GuardError` `RATE_LIMITED` with a `retryAfter` in milliseconds. `janus({ mail: { throttle: { attempts, window } } })` changes the limit, and **`mail: { throttle: false }` turns it off** — a test suite that makes more than five of one request for one address or user over a `fixedClock` needs one or the other. The counts live in the tokens store as `secondFactor` tokens named by a keyed hash of the flow and the address or user — no change for adapters; a flushed or evicting Redis forgets them, and on PostgreSQL they add a row per flow, address and window to the lapsed tokens to delete on a schedule. **A tokens store that cannot count now fails those requests with `STORE_FAILED`** (fail closed), and issues nothing. `JanusErrorCode` gains `MAIL_THROTTLED` and `JanusErrorStatus` gains `429`: a `switch` over either that is exhaustive stops compiling until it handles them. New exports: `MailThrottledError`, `MailConfig`, `MailThrottleConfig`. Five new compile-time refusals (152 in all). `@nxgt/janus-hono`: `bodyOf()` answers `{ code: 'MAIL_THROTTLED', retryAfter }` and `janusErrors()` answers 429 with a `Retry-After` header. `@nxgt/janus-graphql`: `janusGraphQLError()` answers status 429, the message `Too many requests, retry later`, `retryAfter` in `extensions` and a `Retry-After` header in `extensions.http.headers`. `@nxgt/janus-telemetry`: `MAIL_THROTTLED` is a refusal, so its span stays `ok`, and a throttled request writes a `janus.mail.throttled` warning with `janus.mail.flow` and `janus.mail.retryAfter` — never the address.

### Patch Changes

- [#201](https://github.com/softistx/nxgt-janus/pull/201) [`9fd9e98`](https://github.com/softistx/nxgt-janus/commit/9fd9e987226994c551ae49b27277f52eba605f03) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `janus()` now warns (`process.emitWarning`, code `JANUS_THROTTLE_WINDOW`), once per call, when a `tokens.*` lifetime is shorter than `mail.throttle.window`: the last link or code sent can then expire before the refusal ends. The message names each flow, both durations and the fix.

## 0.17.2

### Patch Changes

- [#188](https://github.com/softistx/nxgt-janus/pull/188) [`d8d74ee`](https://github.com/softistx/nxgt-janus/commit/d8d74ee917731e3d5adc781bdd85ba91e084e086) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The exported error classes now define their fields as class fields (`useDefineForClassFields`, aligned with nxgt-data). Instances are otherwise identical, with the same own keys in the same order.
  
  One edge changes: a consumer subclass that declares an accessor for `name`, `code` or an option field such as `userId` or `slot` now has that accessor shadowed by an own data property on the instance. Before, the accessor threw `Attempted to assign to readonly property` (getter only) or was called with the base value (setter). Declare such a field as a class field in the subclass instead.
  
  The JS of `@nxgt/janus-hono`, `@nxgt/janus-mail`, `@nxgt/janus-mongo` and `@nxgt/janus-graphql` also changed (bracket access and an explicit `return;`), with identical behaviour, so they are not bumped.

## 0.17.1

### Patch Changes

- [#184](https://github.com/softistx/nxgt-janus/pull/184) [`1e71a5d`](https://github.com/softistx/nxgt-janus/commit/1e71a5d1ee4cb532a030f262412cecd10f25d3bc) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the devices guide says a new-sign-in notice without a location reads "Unknown" — `Location Unknown`, `Lieu Inconnu` in French — as `@nxgt/janus-mail` 0.9.1 sends it, where it said `—`.

## 0.17.0

### Minor Changes

- [#181](https://github.com/softistx/nxgt-janus/pull/181) [`c0a91ca`](https://github.com/softistx/nxgt-janus/commit/c0a91ca63f7baf8285bc6a73f8cad50410531070) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A sign-in from a new device: janus tells it apart, with a device token it signs and the app keeps in a long-lived cookie — nothing is stored, and the store ports are unchanged.
  
  ```ts
  const auth = janus({ ...config, devices: { keys: [{ id: '2026-09', key: process.env.DEVICES_KEY ?? '' }] } });
  
  const signedIn = await auth.signIn({ email, password }, { device: cookie ?? null });
  if (signedIn.status === 'signedIn') {
    // keep signedIn.deviceToken in the device cookie; signedIn.newDevice says whether to send a notice
  }
  ```
  
  - `janus({ devices: { keys } })` (type `DevicesConfig`): the first key signs, every key checks, in `secondFactor.keys`'s format. A token signed by an older key is known and handed back re-signed with the first. **Removing a key is the only way to forget devices, and it forgets every device that key signed.**
  - `SignInOptions { device?: string | null }`, the last optional argument of `signUp`, `signIn`, `secondFactor.confirm`, `secondFactor.recover`, `signInCode.confirm` and `magicLink.confirm`: the token the client holds, or `null` when it holds none. Absent, devices are not tracked for that call. The challenge of a second factor carries no device: give it again to `secondFactor.confirm` or `recover`. The step-up never counts.
  - Every answer that opens a session carries `newDevice` and `deviceToken`. `signUp` mints the first token and is never new. A malformed, forged, another user's or a forgotten key's token is a new device, never an error.
  - A new event, `user.newDeviceSignedIn`, carrying the new session's `sessionId`, sent once the sign-in is complete.
  - A device given to a `janus()` without `devices`, a device neither a string nor `null`, or options that are not an object (the token itself where `{ device }` belongs) is a bare `TypeError`, thrown before anything is written or spent. Six new compile-time refusals: 147.
  - **Breaking for an exhaustive `switch` over `UserEventType`, which gains `'user.newDeviceSignedIn'`. With `@nxgt/janus-webhooks`, upgrade receivers first.**
  - **Breaking for a `SignedIn` built by hand (a test double): it needs `newDevice` and `deviceToken`.**

## 0.16.1

### Patch Changes

- [#179](https://github.com/softistx/nxgt-janus/pull/179) [`dbabb22`](https://github.com/softistx/nxgt-janus/commit/dbabb22fd60ffb4ce5707f6fb00201ef51d6e50e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the step-up guide shows `@nxgt/janus-mail` 0.8's `mail.stepUp(issued, { name, locale })` sending the code of a step-up answered `via: 'email'`.

## 0.16.0

### Minor Changes

- [#173](https://github.com/softistx/nxgt-janus/pull/173) [`530e301`](https://github.com/softistx/nxgt-janus/commit/530e301eaf523af0b4f1d637e1990564bde70489) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **`signInCode.confirm` and `magicLink.confirm` now drop the password and sign out every session when they prove an e-mail never verified before.** Anyone could sign up with somebody else's e-mail and a password of their own; when the address's owner later signed in by code or link, the e-mail turned verified while that password — and the session `signUp` opened — kept working. The first proof now ends both, as `resetPassword.confirm` does:
  
  - In the write that proves the e-mail, the password is removed (`hasPassword` turns `false`). Every session of the user is revoked, and the reset links and second-factor challenges still waiting are spent, before that write and again after it — and before the new session, or second-factor challenge, is opened. An outage in the sign-outs before the write leaves the e-mail unproved, so the owner's next code or link runs all of it again.
  - `user.emailVerified` is sent, then **`user.passwordChanged` when a password was dropped**, even if an outage interrupts the sign-outs. `@nxgt/janus-mail`'s `passwordChanged` notice, sent on that event, tells the inbox's owner.
  - **An e-mail already verified changes nothing**: no write, no sign-out, no event. An e-mail changed by `update` is unverified again, so its first proof by code or link drops the password too.
  - **A user who signed up with a password and signs in by code or link before verifying has no password afterwards**: `signIn` answers `CREDENTIALS_INVALID` with `reason: 'noPassword'`. Offer `setPassword` after such a sign-in, or send `verifyEmail` at sign-up.
  - The second factor goes too, in the same write — see the entry on the second factor.
  - No change to the store port or the conformance suite: `updateUser` with `password: null` and `revokeUserSessions` were already required, and are already tested.
  
  The README trap that told you to sign out everywhere on `user.emailVerified` yourself is replaced; the sign-in link and sign-in code guides, the events guide, troubleshooting (`CREDENTIALS_INVALID`) and `@nxgt/janus-mail`'s docs say what changed.

- [#176](https://github.com/softistx/nxgt-janus/pull/176) [`fba19d4`](https://github.com/softistx/nxgt-janus/commit/fba19d47836fb4dfbe11df7e5a184284082ac061) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **`signInCode.confirm` and `magicLink.confirm` now remove the second factor too when they prove an e-mail never verified before.** Anyone could sign up with somebody else's e-mail, then enrol and activate a second factor on their own phone; when the address's owner later signed in by code or link, the password was dropped but the factor stayed, so the owner was asked for a code they could never produce. The write that proves the e-mail now drops the second factor with the password:
  
  - The factor is removed whether active or still waiting for its first code, with its recovery codes (`hasSecondFactor` turns `false`, `secondFactor.recoveryCodesLeft` answers `null`) — the same write `secondFactor.disable` makes. The owner's sign-in answers a session, not a challenge, and a challenge left waiting was already spent.
  - **`user.secondFactorDisabled` is sent when an active factor was removed**, after `user.emailVerified` and `user.passwordChanged`, from the same `finally` — so an outage in the sign-outs after the write still reports it. `@nxgt/janus-mail`'s `twoFactorDisabled` notice, sent on that event, tells the inbox's owner. A factor still waiting was never asked for, and sends nothing, as for `disable`.
  - **An e-mail already verified changes nothing**: the factor is kept and `confirm` answers a challenge, as `signIn` does.
  - **A user who enrolled a factor before proving their own e-mail loses it on their first sign-in by code or link**: the library cannot tell them from someone who registered their address. Send `verifyEmail` before offering `secondFactor.enroll`.
  - No change to the store port or the conformance suite: `updateUser` with `secondFactor: null` was already required, and is already tested.
  
  The README (sign-in codes, sign-in links, second factor, events and the trap that said the factor was kept), the sign-in link, sign-in code, second factor and events guides, troubleshooting (`SECOND_FACTOR_NOT_ENROLLED`, `CREDENTIALS_INVALID`) and the roadmap say what changed.

### Patch Changes

- [#178](https://github.com/softistx/nxgt-janus/pull/178) [`819c954`](https://github.com/softistx/nxgt-janus/commit/819c95494bdefe372284ef25a630c3f601d7765a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the sign-in link guide sends the link's page with `Referrer-Policy: strict-origin` instead of `no-referrer`, and says why. Under `no-referrer` the browser posts the page's form with `Origin: null`, so the guide's own `confirmLink` route, which checks `Origin` alone, refused every sign-in behind that page — and a check that tries `Sec-Fetch-Site` first refused it wherever the browser sends none. With `strict-origin` a `Referer` holds the origin only, never the token. The README's sign-in link trap names the header, and troubleshooting has an entry for the `403` on the link's own button.

## 0.15.0

### Minor Changes

- [#170](https://github.com/softistx/nxgt-janus/pull/170) [`3468e6b`](https://github.com/softistx/nxgt-janus/commit/3468e6b1e010e2e50cb0e2e0cf299f469aadf906) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Sign in with a link sent by e-mail — a magic link — on every user type with an e-mail, with or without a password: `auth.magicLink.request(email)` and `auth.magicLink.confirm(token)`.
  
  - `request(email)` answers `{ token, email, expiresAt, user }`, or `null` for nobody and for an inactive user alike. The token is 32 random bytes, base64url, for a link to a page of yours; only its hash is stored. It lives fifteen minutes, `tokens.magicLink`. **Only the last link sent works**: a new `request` spends the ones before, and requests that race leave at most one live.
  - `confirm(token)` spends the token in one conditional write — of two confirmations at once, one signs in — refuses `TOKEN_STALE` and `USER_INACTIVE`, marks the e-mail verified with a `user.emailVerified` event, and answers what `signIn` answers: a session, or a second-factor challenge when the user's factor is active. **Confirm it from a `POST`**, from a page the link opens: a mail scanner that follows the link's `GET` must spend nothing. The guide, `docs/guide/magic-link.md`, has that page.
  - A link is not ended by a password write — the password proves nothing a link does, as for a sign-in code — and is not counted by the sign-in throttle, which counts passwords. Rate-limit `request` per address and per client.
  - **Breaking for an adapter: `TokenKind` gains `'magicLink'`**, a kind of its own so a sign-in code's challenge — handed to whoever asked for the code — is never redeemed as a link. A store that lists the kinds — a `CHECK`, a validator's enum — adds it. **Breaking for an exhaustive `switch` over `TokenKind`** too.
  - The conformance suite has 55 cases: `tokens.everyKind` lists `magicLink`, and the new `tokens.magicLinkKind` holds that a link and a sign-in code are never counted, spent nor answered as each other.
  - `MagicLinkApi` is exported, as a type. Four new compile-time refusals: 141.
  - Docs: the sign-in code guide and `SignInCodeApi.request`'s comment no longer say the earlier codes stay valid after a new `request` — they are spent, as the rest of the documentation says.

### Patch Changes

- [#171](https://github.com/softistx/nxgt-janus/pull/171) [`c69356d`](https://github.com/softistx/nxgt-janus/commit/c69356da514446558f728ac45981aaecef88be1d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the sign-in link guide shows `@nxgt/janus-mail`'s `mail.magicLink` and links to `@nxgt/janus-hono`'s routes and `@nxgt/janus-telemetry`'s events; the e-mail flows guide lists the sign-in link e-mail, and says which of janus-mail's links are optional.

## 0.14.0

### Minor Changes

- [#167](https://github.com/softistx/nxgt-janus/pull/167) [`f171ae3`](https://github.com/softistx/nxgt-janus/commit/f171ae3abed8780e9cf61999daf48a3d2cd192ef) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Two new user events, so a listener can tell the user their password or e-mail changed — whoever changed it:
  
  - **`user.passwordChanged`**, sent by `changePassword` and `setPassword` once the password is written and the older reset links and second-factor challenges are spent — from a `finally`, so an outage spending them still reports the write. A reset is still `user.passwordReset` alone, never both: a listener that cares about every new password handles both types. A `changePassword` refused sends nothing; a first password `setPassword` gives a user created without one sends it too.
  - **`user.emailChanged`**, sent by an `update` that changed the e-mail — added, replaced or removed — compared normalised, the same test that makes the new address unverified: a change of case only sends nothing. It carries **`formerEmail`**, the address before the update as it was stored, or `null` for a user who had none — the one event that carries more than the user's id, since nothing keeps the old address once the write landed and a notice belongs in that inbox:
  
  ```ts
  if (event.type === 'user.emailChanged' && event.formerEmail != null) {
  	const user = await auth.get(event.userId);
  	await mail.emailChanged({ name: user.name, formerEmail: event.formerEmail, newEmail: user.email });
  }
  ```
  
  `UserEvent` gains `formerEmail?: string | null`, absent on every other type. Both are sent after the write, awaited, and a listener that throws is a `JANUS_EVENT_FAILED` warning, never a failed flow, as for the other types.
  
  **Breaking for an exhaustive `switch`: `UserEventType` has two more members**, `'user.passwordChanged'` and `'user.emailChanged'`. A `switch` that exhausts it no longer compiles until it handles them. Receivers on `@nxgt/janus-webhooks` before 0.6.0 answer `null` for the two new types, and a `@nxgt/janus-webhooks-redis` queue before 0.4.0 cannot read them back: upgrade them first, or leave the types out of their endpoint's `types`.

- [#169](https://github.com/softistx/nxgt-janus/pull/169) [`b3c2487`](https://github.com/softistx/nxgt-janus/commit/b3c248732df07bac2d5ca4e8d218092b491b7b10) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Behaviour change — `signIn` now throttles password guessing, on by default.** Past ten passwords tried at one login in a 15-minute window, `signIn` answers `CREDENTIALS_INVALID` with `reason: 'throttled'` and `retryAfter` — the seconds until the next window — **even for the right password**, until the window ends. Nothing locks: the next window signs in. A login nobody holds is counted as a registered one is, so the throttle does not reveal which logins exist; a password sign-in that opens a session starts the login's count again — with a second factor active, only its code or a recovery code does, so the password alone buys no more than ten challenges per window; the count is taken before anything is compared, so of twenty passwords tried at once exactly ten are. `janus({ signIn: { throttle: { attempts, window } } })` changes the limit, and **`signIn: { throttle: false }` turns it off** — a test suite that tries more than ten wrong passwords at one login over a `fixedClock` needs one or the other. The counts live in the tokens store as `secondFactor` tokens named by a keyed hash of the login — no change for adapters, and a flushed or evicting Redis forgets them. **On PostgreSQL, lapsed tokens are never collected**: every login tried, registered or not, adds a row per window, so schedule `delete from tokens where expires_at < now() - interval '1 hour'` (schema-qualified if your tables have their own schema). Somebody who knows a login can keep its password sign-in shut by trying ten passwords every window; a sign-in code, when wired, still opens it. **A tokens store that cannot count now fails every password sign-in with `STORE_FAILED`** (fail closed), where before `signIn` read no token. `JanusError` gains `retryAfter`, and `CredentialRefusal` gains `'throttled'`: a `switch` over it that is exhaustive stops compiling until it handles it. Six new compile-time refusals (137 in all). This corrects 0.13.0's note that nothing counts failed passwords: `signIn` now counts them per login, and the passwords guide says so; a limiter per client is still yours. `@nxgt/janus-hono`: `bodyOf()` answers a throttled refusal `{ code, retryAfter }` and `janusErrors()` adds a `Retry-After` header. `@nxgt/janus-graphql`: `janusGraphQLError()` puts `retryAfter` in `extensions` and a `Retry-After` header in `extensions.http.headers`. `@nxgt/janus-telemetry`: a throttled sign-in is a `janus.signIn.throttled` warning with `janus.signIn.retryAfter`, instead of `janus.signIn.refused`.

## 0.13.0

### Minor Changes

- [#164](https://github.com/softistx/nxgt-janus/pull/164) [`fac44ba`](https://github.com/softistx/nxgt-janus/commit/fac44baa935d90c451d05b942c8158606da2f1b2) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Behaviour change — security fix: an old reset link no longer works.** `resetPassword.request` now spends the user's earlier reset links, so only the last e-mail's link works, and every password write — `resetPassword.confirm`, `changePassword` and `setPassword` — spends every reset link still live. Before, a link sent before the password was reset or changed could still replace the new password. Such a link now answers `TOKEN_SPENT`. The links are spent after the password is written; an outage at that step fails the call with `STORE_FAILED`, and the next `request` spends them. Sign-in codes and step-ups are not spent: the password proves neither. No change for adapters: the existing `TokenStore.spendUserTokens` does it. Docs: the passwords guide says to rate-limit `signIn` per login and per client — nothing counts failed passwords.

## 0.12.0

### Minor Changes

- [#158](https://github.com/softistx/nxgt-janus/pull/158) [`87852d5`](https://github.com/softistx/nxgt-janus/commit/87852d5652adcc9a980d9a5f700d27defadffcd7) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A step-up: a signed-in user proves again who they are before a sensitive action — changing the e-mail, disabling the second factor, deleting the account.
  
  - `stepUp.request(user)`, on every user type with an e-mail, issues a challenge: with a six-digit code to e-mail (`via: 'email'`), or — for a user whose second factor is active — to confirm with a code from their app (`via: 'secondFactor'`), so a step-up is never weaker than the sign-in the account asks for. One step-up is live per user; a challenge lives `'10m'`, `tokens.stepUp` in `janus()`'s configuration.
  - `stepUp.confirm(request, challenge, code)` checks the code and moves `authenticatedAt` of the session the request presents to now, answering that session. It opens no session. Five attempts per challenge; an app's codes are also counted per user, five per 15-minute window, in the count `regenerateRecoveryCodes` keeps.
  - `assertFresh(session, maxAge, clock?)` refuses a session that proved who it is `maxAge` ago or more with `StepUpRequiredError`, a new exported class.
  - **Breaking for an exhaustive `switch`: `JanusErrorCode` gains `'STEP_UP_REQUIRED'`**, which `statusOf` answers 403.
  - `session.authenticatedAt` is when the session last proved who it is — at the sign-in, or since by a step-up — no longer only when it was opened.
  - A step-up whose session is signed out while the code is checked is `TOKEN_UNKNOWN`, `stepUp.confirm: the session was signed out while the code was checked` — the session is never brought back.

- [#157](https://github.com/softistx/nxgt-janus/pull/157) [`1c7d59e`](https://github.com/softistx/nxgt-janus/commit/1c7d59eb7e74ee6e10c662af90fbd097a4132199) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The store port gains what a step-up needs — a signed-in user confirming a sensitive action. No flow uses it yet: `stepUp.request` and `stepUp.confirm` come next.
  
  - **Breaking for an adapter: `SessionStore.reauthenticateSession(id, at)` is a new required method.** It moves a standing session's `authenticatedAt` to `at`, in one conditional write, and answers the record as written; `null` for no session or a revoked one, which it never brings back. `janus()` refuses a store without it at wiring: `store.sessions has no method reauthenticateSession`.
  - **Breaking for an exhaustive `switch`: `TokenKind` gains `'stepUp'`**, the challenge of a step-up — a kind of its own, so a sign-in code never confirms an action nor an action's code signs anyone in. A store that lists the kinds — a `CHECK`, a validator's enum — adds it.
  - The conformance suite has 54 cases, five of them new: `sessions.reauthenticate`, `sessions.reauthenticateRace` (a confirmation racing a revocation never brings the session back), `tokens.everyKind` (a token of every kind stored, counted and spent), `tokens.stepUpKind`, and `outage.reauthenticateSession`.

## 0.11.0

### Minor Changes

- [#154](https://github.com/softistx/nxgt-janus/pull/154) [`9e4bbf5`](https://github.com/softistx/nxgt-janus/commit/9e4bbf53891d98be7291f2e7589a5451903bfa73) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `auth.secondFactor.recoveryCodesLeft(user)` answers how many recovery codes the user still holds: the count `recover` answers as `recoveryCodesLeft`, read again for whoever did not see that answer. A `user.recoveryCodeUsed` listener names the user only, so it can now tell the user how many codes remain:
  
  ```ts
  if (event.type === 'user.recoveryCodeUsed') {
  	const left = await auth.secondFactor.recoveryCodesLeft(event.userId); // 9
  }
  ```
  
  It answers `null` for a user with no active factor — none, or one still waiting for its first code — and `0` for an active factor whose codes are all spent. An unknown id is `NOT_FOUND`, and a store that fails throws `STORE_FAILED`. It writes nothing and needs no key. Using the answer as a `number` without checking for `null` is a compile error, which brings the refusal count to 124.

## 0.10.0

### Minor Changes

- [#147](https://github.com/softistx/nxgt-janus/pull/147) [`af8bf10`](https://github.com/softistx/nxgt-janus/commit/af8bf104d671f17a843d672ae86ae9ddad2559fb) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `statusOf(code)` is exported from `@nxgt/janus`: the HTTP status each `JanusErrorCode` deserves — `STORE_FAILED` 503 and nothing else, `NOT_FOUND` 404, `CREDENTIALS_INVALID` and `CODE_INVALID` 401, … — typed as `JanusErrorStatus`, the union of the eight literals it answers. It is the one table the integrations share, so a Hono route and a GraphQL field answer a code the same way; the errors guide now imports it instead of writing it out.
  
  `CheckArgs<C, T, P>`, the options argument of `can()` — `ctx` required exactly when a `when` is reachable — is exported from `@nxgt/janus/permissions` as a type, for a function of your own that wraps `can()` and should refuse the same mistakes.

- [#146](https://github.com/softistx/nxgt-janus/pull/146) [`7a419b9`](https://github.com/softistx/nxgt-janus/commit/7a419b9989de593b354dbf1ffdf6791202be6c0b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Recovery codes for the TOTP second factor: a user whose phone is gone can still sign in, without an operator resetting the account.
  
  - **`secondFactor.activate` now answers `{ user, recoveryCodes }`**: ten codes, written `xxxxx-xxxxx`, shown once. Only their keyed hashes are stored (HMAC-SHA-256 under a key derived from `secondFactor.keys`, bound to the user's id), so no call answers them again.
  - **`secondFactor.recover(challenge, code)`** redeems `signIn`'s challenge with a recovery code instead of the app's code, and answers the session with `recoveryCodesLeft`. The code is spent in one write under the version read: of two sign-ins using the same code at once, one opens a session and the other is `VERSION_CONFLICT`. The challenge's five attempts are shared with `confirm`, and a wrong or used code is `CODE_INVALID` with `attemptsLeft`.
  - **`secondFactor.regenerateRecoveryCodes(user, code)`** takes a fresh code from the app, replaces every code, and answers the new ones once. It is `SECOND_FACTOR_NOT_ENROLLED` without an active factor: `secondFactor.regenerateRecoveryCodes: the user has no active second factor — recovery codes come with one`.
  - `disable` removes the codes with the factor.
  - Two new user events: `user.recoveryCodesRegenerated` and `user.recoveryCodeUsed`, named by id alone like the others.
  
  **Breaking: `activate` answers `{ user, recoveryCodes }`, not the user.** `(await auth.secondFactor.activate(user, code)).hasSecondFactor` no longer compiles (`TS2339 … on type 'RecoveryCodesIssued<…>'`); read `.user`, and show `recoveryCodes` to the user.
  
  **Breaking: `UserEventType` has two more members.** A `switch` that exhausts it no longer compiles until it handles them. Receivers on `@nxgt/janus-webhooks` before 0.4.0 answer `null` for the two new types: upgrade them first, or leave the types out of their endpoint's `types`.
  
  **Keep a sealing key while recovery codes are hashed with it.** A code hashed under a key no longer in `secondFactor.keys` is a bare `TypeError`: `<call>: a recovery code is hashed with the key "<id>", which secondFactor.keys no longer holds — keep a key until no secret or recovery code uses it`. Codes cannot be hashed again under the new key, since only their hashes are kept: regenerate them, or keep the old key.

- [#143](https://github.com/softistx/nxgt-janus/pull/143) [`0789c39`](https://github.com/softistx/nxgt-janus/commit/0789c39bcc86f0b14738032020254b2d9465da0f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The identity stores' port gains a user's recovery codes. `SecondFactorRecord` has a new field, `recoveryCodes: readonly string[]`: the keyed hashes of the codes a user can sign in with when their phone is gone, opaque to a store like `secret`, in order, and `[]` for none. A patch that names `secondFactor` replaces the codes whole, and `secondFactor: null` removes them with the factor. `enroll` now writes a factor with `recoveryCodes: []`.
  
  The conformance case `users.secondFactorSlot` checks it: the codes round-trip in order, `[]` comes back as a factor with no codes and never as `null`, a patch replaces the array whole, and `secondFactor: null` clears it. The case now lives in `conformance/cases/users/second-factor.ts`; its id is unchanged.
  
  **Breaking for a third-party adapter: it must store and answer `recoveryCodes`.** Until it does, it no longer compiles against `SecondFactorRecord`, and `users.secondFactorSlot` fails. Read a factor written before the field existed as `[]` — a nullable column, an optional field — rather than rewriting every user. The port change alone changes nothing for an application; the flows that hand out and accept the codes, and what they change, are in their own entry. The official adapters follow in `@nxgt/janus-drizzle` 0.4 and `@nxgt/janus-mongo` 0.5; `@nxgt/janus-redis` stores no user.

- [#149](https://github.com/softistx/nxgt-janus/pull/149) [`c9bcfe0`](https://github.com/softistx/nxgt-janus/commit/c9bcfe0ff6eff1347f6116a773be2df9d3893fa6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Behaviour change: `secondFactor.regenerateRecoveryCodes` counts its attempts.** Its code from the app was the only thing between a stolen session and new recovery codes, and nothing bounded the guesses. It now takes five attempts per user per 15-minute window — the same five a challenge takes — counted by the store before the code is compared, so every process over the same store shares the count.
  
  - A code that does not match is `CODE_INVALID` with `attemptsLeft`: what the window has left. It carried none before.
  - Past the fifth, every call in the window is `CODE_INVALID` with `attemptsLeft: 0` — **the right code included**, compared by nobody — and writes nothing: `secondFactor.regenerateRecoveryCodes: too many codes tried — wait for the next 15-minute window`. Tell the user to wait; `attemptsLeft: 0` also comes with the fifth wrong code, after which the next call is this refusal.
  - A code accepted — a regenerate, or a sign-in finished with the app — starts the count again. A password written does not.
  - The same code tried twice at once regenerates once; the other call is `VERSION_CONFLICT`. A store that fails throws `STORE_FAILED`, never a refusal.
  
  No port change: the count is a one-time token of kind `secondFactor`, counted by `TokenStore.countAttempt`, whose secret is a keyed hash nobody is given — it cannot be redeemed as a challenge. No adapter or migration to update.

## 0.9.0

### Minor Changes

- [#125](https://github.com/softistx/nxgt-janus/pull/125) [`0be654f`](https://github.com/softistx/nxgt-janus/commit/0be654f2fb2d02186cf68cab070d59b8b039d129) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Two new user events tell you when a user's second factor was turned on or off:
  
  - `user.secondFactorEnabled` is sent by `secondFactor.activate`, once the first code made the factor active. `enroll` sends nothing, because it only leaves the factor waiting.
  - `user.secondFactorDisabled` is sent by `secondFactor.disable` when it removed an active factor. A user who had no factor, a factor still waiting for its first code, or a second `disable` sends nothing.
  
  Both follow the other events' rules: the listener runs after the write and is awaited, the event names the user by id alone, a refused call sends nothing, and a listener that throws fails no flow but is reported as a `JANUS_EVENT_FAILED` warning.
  
  `UserEventType` now has six members. A `switch` over `event.type` that ends in a `never` check stops compiling until it handles the two new ones. Upgrade `@nxgt/janus-webhooks` and `@nxgt/janus-webhooks-redis` with this version, and upgrade every webhook receiver before the sender.

## 0.8.8

### Patch Changes

- [#97](https://github.com/softistx/nxgt-janus/pull/97) [`9f196da`](https://github.com/softistx/nxgt-janus/commit/9f196da2edcd9231fdc3a21a5f928fa085bf5ab4) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the roadmap and the e-mail guides point to `@nxgt/janus-mail`, now released, for the flows' e-mails ready-made in English and French.

## 0.8.7

### Patch Changes

- [#94](https://github.com/softistx/nxgt-janus/pull/94) [`1e3a5c5`](https://github.com/softistx/nxgt-janus/commit/1e3a5c582a1fc280eabf865fea77d25089ed91ee) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The guides point to `@nxgt/janus-mail`, the ready-made e-mails of the flows — in progress and private: e-mail verification and password reset in `email-flows.md`, the sign-in code in `sign-in-code.md`, and the roadmap entry *Sending the e-mails* moves to *Now*. The vocabulary gains *issued* and *notice*, and *integration* names the mail package.

## 0.8.6

### Patch Changes

- [#90](https://github.com/softistx/nxgt-janus/pull/90) [`24b2067`](https://github.com/softistx/nxgt-janus/commit/24b20673eea1f96316a216b2b2c973bbd493330e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the minimum server versions the READMEs promise are now tested on every CI run, and the docs say so. `@nxgt/janus-drizzle` passes both conformance suites on PostgreSQL 15 as well as 17, over each driver; `@nxgt/janus-redis` and `@nxgt/janus-webhooks-redis` pass theirs on Redis 7.0 and Valkey 7.2 as well as Redis 7.4. The adapters guide of `@nxgt/janus` lists the same versions.

## 0.8.5

### Patch Changes

- [#80](https://github.com/softistx/nxgt-janus/pull/80) [`fd78107`](https://github.com/softistx/nxgt-janus/commit/fd78107d8906c0eba023ffcb28282c0e417b473d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Conformance: a suite run from the published package now recognises two copies of `@nxgt/janus` — `the error is named StoreFailure but is not @nxgt/janus's StoreFailure: two copies of @nxgt/janus are installed …` — instead of answering `expected StoreFailure2, got StoreFailure`. The bundler renames the class in `dist`, and the probe compared against that renamed name.

## 0.8.4

### Patch Changes

- [#77](https://github.com/softistx/nxgt-janus/pull/77) [`8bb87ea`](https://github.com/softistx/nxgt-janus/commit/8bb87ea1943dc473c450337f99036e4670eff402) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Permissions: `list()` through a `fromField` with no `lookup` now names the subject's type in its `TypeError` — `…has no lookup to find the records naming a subject of type 'staff' — …` — never the subject's id: a message reports a shape, never a value.

## 0.8.3

### Patch Changes

- [#75](https://github.com/softistx/nxgt-janus/pull/75) [`1c179bd`](https://github.com/softistx/nxgt-janus/commit/1c179bd3a0fd834b8ac2826e01440475c879eb95) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Permissions: an object or subject id holding a NUL character or a lone surrogate — which no store can keep — is held by nobody. `can()` answers `false` and `list()` an empty page for one before any store call, a `fromField` whose value holds one names nobody, `list()` leaves out one a `lookup` answers, and `grant()` and `revoke()` refuse one with a `TypeError` instead of reaching the store, where PostgreSQL alone failed with `STORE_FAILED`. The relation store conformance suite adds `relations.edgeCharacters`: every other character in an id round-trips.

## 0.8.2

### Patch Changes

- [#72](https://github.com/softistx/nxgt-janus/pull/72) [`14fd30c`](https://github.com/softistx/nxgt-janus/commit/14fd30cde0a96dd93c1a199418196443ccde24df) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The roadmap lists `@nxgt/janus-webhooks` v0.1.0 as shipped, and the events guide, the README and the JSDoc of `events` point to it as released.

## 0.8.1

### Patch Changes

- [#70](https://github.com/softistx/nxgt-janus/pull/70) [`396f4dc`](https://github.com/softistx/nxgt-janus/commit/396f4dc38dbc76b462da78833784f71b2abbdbd4) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The roadmap moves Webhooks to Now: `@nxgt/janus-webhooks`, the package that signs and delivers user events, is under way.

## 0.8.0

### Minor Changes

- [#68](https://github.com/softistx/nxgt-janus/pull/68) [`206c2f0`](https://github.com/softistx/nxgt-janus/commit/206c2f0a2c496b964199a9f3cce5fb9d379cb1a2) Thanks [@SteveGT96](https://github.com/SteveGT96)! - User events: `janus({ events })` hears what happened to a user once it is written.
  
  - `events` is one function, called with a `UserEvent` of type `user.created` (`create`, `signUp`), `user.emailVerified` (`verifyEmail.confirm`, and the link of `resetPassword.confirm` or the code of `signInCode.confirm`, never for an e-mail already verified), `user.passwordReset` (`resetPassword.confirm`) or `user.deleted` (`delete`, once).
  - An event names the user by id alone: `{ id, type, occurredAt, userId, userType }`. Its `id` is a UUIDv7 minted for it, which is the key to deliver it once. It carries no login, no e-mail, no field and no secret.
  - The listener runs after the write has landed — `signUp` before it opens the session, `signInCode.confirm` before it opens the session or the second-factor challenge; `resetPassword.confirm` after it revokes the old sessions, and `delete` after it removes the sessions, tokens and tuples, sending the event even when a store outage interrupts those — and is awaited before the flow answers, so a durable queue has the event by then. `occurredAt` is the write's own time. A listener that throws fails no flow: the write happened. The failure is a `JANUS_EVENT_FAILED` warning that names the event type, its id and the user id, never the failure's message.
  - `webhooks({ … })` from the coming `@nxgt/janus-webhooks` will sign and deliver the events; any function will do meanwhile.

## 0.7.0

### Minor Changes

- [#66](https://github.com/softistx/nxgt-janus/pull/66) [`9061454`](https://github.com/softistx/nxgt-janus/commit/9061454e31b6a96097bf44467f99e67c32c86c0f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - At most one sign-in code live per user, and challenges that end when they should.
  
  - **At most one sign-in code is live per user.** `signInCode.request` issues its code, then spends every other challenge of that user, so only the code in the last e-mail works and an earlier one answers `TOKEN_SPENT`. Requests that race cannot each keep a code: at most one survives. Rate-limit `request` per address, because every call sends an e-mail and cancels the code before it.
  - **Writing a password ends the sign-ins left waiting on a second factor.** `resetPassword.confirm`, `setPassword` and `changePassword` spend every open `secondFactor` challenge of the user, so whoever had the old password cannot finish a sign-in they started with it.
  - **A sign-in that is still running when the password is written is refused.** `signIn` reads the user again once it has answered. If the password it verified is no longer theirs, it revokes the session it opened, or spends its challenge, and throws `CREDENTIALS_INVALID`. A hash rewritten for the same password is not a change.
  - **Another user type's `confirm` spends a challenge at its fifth attempt**, as a fifth wrong code does. This applies to `secondFactor.confirm` and `signInCode.confirm`. Calls after that answer `TOKEN_SPENT`, where they used to answer `CODE_INVALID` with `attemptsLeft: 0`.
  - **`verifyEmail.confirm` and `resetPassword.confirm` check the e-mail again on the record they write.** An address changed while the link was being redeemed answers `TOKEN_STALE`, and nothing is written.
  - **`SecondFactorRequired` carries `userId`**, for your logs and rate limits. Answer the visitor the challenge alone.
  - **For adapter authors:** `TokenStore` gains `spendUserTokens(userId, kind, at, except?)`. It spends the unspent tokens of one user and one kind, except the one whose hash is `except`, and answers how many. It never spends a token that a racing `consumeToken` also spends. The conformance suite has four new cases (49 in all), including its outage case. `@nxgt/janus-drizzle`, `@nxgt/janus-mongo` and `@nxgt/janus-redis` implement it, with no migration, sync or new Redis command. The port also now states something the core relies on: a read sees every write that completed before it, so never read from a secondary or a read replica. No suite can check this.
  - **janus-telemetry:** `janus.signIn.secondFactor` carries the `user.id` of the user asked for a code.

## 0.6.0

### Minor Changes

- [#64](https://github.com/softistx/nxgt-janus/pull/64) [`6e06d6f`](https://github.com/softistx/nxgt-janus/commit/6e06d6f918044454f1ea8144b1909c1be57e7579) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Sign in with a code sent by e-mail, with no password needed.
  
  - `auth.<type>.signInCode.request(email)` answers `{ code, challenge, email, expiresAt, user }`. It answers `null` when nobody holds that e-mail or the user is inactive, and never says which. Send `code` by e-mail, and keep `challenge` with the visitor.
  - `auth.<type>.signInCode.confirm(challenge, code)` checks the code, marks the e-mail verified and signs the user in. A user with an active second factor is still asked for it.
  - The code is six digits and lives ten minutes (`tokens.signInCode`). It takes five attempts, counted by the store before the code is compared. Only its hash is stored, keyed by the challenge.
  - **Rate-limit `request` per e-mail and per client.** Every call issues a new challenge with five attempts of its own, so the attempts bound one challenge, not one account.
  - It exists on every user type with an e-mail, including one without a password.
  - **janus-telemetry:** a new `janus.signInCode.sent` event. A sign-in by code is a `janus.signIn` event with `janus.signIn.code: true`, and a refused code is a `janus.signIn.refused` warning, marked the same way. Neither the code nor the challenge is ever written.
  - **janus-hono:** the routes guide shows a sign-in by code.

## 0.5.0

### Minor Changes

- [#62](https://github.com/softistx/nxgt-janus/pull/62) [`daa00a1`](https://github.com/softistx/nxgt-janus/commit/daa00a196bd1935d8d53cdb6481367e41e65ee4d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A TOTP second factor, for every user type with a password.
  
  - `janus({ secondFactor: { issuer, keys } })` turns it on. `keys` seal every TOTP secret with AES-256-GCM before a store sees it. The first key seals and every key opens, so keys rotate.
  - `auth.<type>.secondFactor` has four flows:
    - `enroll(user)` answers `{ secret, uri }`.
    - `activate(user, code)` makes the factor active.
    - `disable(user)` removes it.
    - `confirm(challenge, code)` opens the session.
  - **Breaking, once `secondFactor` is configured:** `signIn` answers `{ status: 'signedIn', … }` or `{ status: 'secondFactor', challenge, expiresAt }`. Switch on `status`. Without `secondFactor`, `signIn` still answers a session. `SignedIn` now carries `status: 'signedIn'` everywhere.
  - A challenge lives five minutes and takes five attempts. A code is accepted once. A user with an active factor is never signed in by a `janus()` without keys: that is a `TypeError`.
  - New codes: `CODE_INVALID` (a `TokenError`, carrying `attemptsLeft`), `SECOND_FACTOR_NOT_ENROLLED` and `SECOND_FACTOR_ACTIVE` (a new `SecondFactorError`).
  - `User` gains `hasSecondFactor`, and a schema may no longer declare that field.
  - **janus-hono:** `CODE_INVALID` is answered 401, with `attemptsLeft` in the body. The two `SECOND_FACTOR_*` codes are answered 409.
  - **janus-telemetry:** `janus.signIn` records `janus.signIn.status`. New events: `janus.signIn.secondFactor`, and `janus.secondFactor.enrolled`, `.activated` and `.disabled`. A refused code warns with `janus.secondFactor.attemptsLeft`. No secret, challenge or code is ever written.

## 0.4.0

### Minor Changes

- [#60](https://github.com/softistx/nxgt-janus/pull/60) [`23c5801`](https://github.com/softistx/nxgt-janus/commit/23c5801d801bb927b137da7f88d6abfee853900d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The store port gains what one-time codes need. No flow uses it yet: the second factor and e-mail sign-in codes come next.
  
  - `UserRecord.secondFactor` is a TOTP secret, which the core will seal once the second factor ships, with its confirmation and the last step accepted, or `null`. `UserPatch` names it like `password`.
  - `TokenRecord` gains `codeHash` and `attempts`, and `TokenKind` gains `'secondFactor'` and `'signInCode'`.
  - `TokenStore.countAttempt(tokenHash, kind)` is a new required method. It is one conditional write that counts an attempt at a code and answers the token after it. A spent token is answered as it is, and an unknown one is `null`.
  
  **For an adapter author:** implement `countAttempt`, store the new fields, and run the conformance suite. It has six new cases, including twenty concurrent attempts that must answer twenty distinct counts, and attempts racing a redemption that must never be counted once it spent the token.
  
  **`@nxgt/janus-drizzle`:** `users` gains four `second_factor_*` columns, and `tokens` gains `code_hash` and `attempts`. Run `drizzle-kit generate`, then migrate, before deploying.
  
  **`@nxgt/janus-mongo`:** rewrite no document, but **run `syncMongoAdapter(db)` or `syncMongoStores(db)` before deploying**. The validator the previous sync wrote refuses the new fields, so every sign-up and one-time token fails with `STORE_FAILED` (`Document failed validation`) until it runs. A document written before reads as no second factor, no code and no attempt.
  
  **`@nxgt/janus-redis`** needs no migration: a token written before reads as no code and no attempt.

## 0.3.0

### Minor Changes

- [#58](https://github.com/softistx/nxgt-janus/pull/58) [`9c64782`](https://github.com/softistx/nxgt-janus/commit/9c64782611e21e6e62d5cd332b48f982f2cbbc63) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A user type may also be an object type. `defineModel` no longer refuses `staff` under `types`. A staff member is then asked `can()`, granted relations and listed like any object; who may edit them is a relation on them.
  
  `setOf(user, relation)` is new, exported from `@nxgt/janus` with its type `SetOf` and the predicate `isSetOf`. It is the one way to write a subject set on such a type: `grant(note, 'readers', setOf(bob, 'managers'))`. A spread of a set keeps its mark; `JSON` and `structuredClone` drop it.
  
  - A user passed as it is stays that user, even with a field named `relation`. On such a type, `{ type: 'staff', id, relation }` written out is a compile error in `grant()` and `revoke()`; `can()` and `list()` accept it and ask about the user, a gap the README names.
  - A set on a user type the model does not declare under `types` is refused by `can()`, `list()`, `grant()` and `revoke()`, and by the compiler first.
  - `parseSubject` and `parseTuple` now answer a set as `setOf` makes it: frozen and marked. Compare one with `setOf(…)` or through `formatSubject`, not with a plain `{ type, id, relation }`.
  - A set passed where a relation admits only the entity is now refused at compile time, as it already was at run time.
  - `parseSubject` is typed `Entity | SetOf`.
  - The `… is no subject set` messages name the type and the relation, no longer the id: `staff#managers`, never `staff:<id>#managers`, as a message reports a shape and never a value.

## 0.2.2

### Patch Changes

- [#55](https://github.com/softistx/nxgt-janus/pull/55) [`b04520d`](https://github.com/softistx/nxgt-janus/commit/b04520df723cedb49863058d10124ee0968dd904) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The roadmap lists `@nxgt/janus-drizzle`, `@nxgt/janus-redis`, `@nxgt/janus-telemetry` and `@nxgt/janus-kit` as shipped, and every Shipped entry names the version it came in.

## 0.2.1

### Patch Changes

- [#52](https://github.com/softistx/nxgt-janus/pull/52) [`79bb857`](https://github.com/softistx/nxgt-janus/commit/79bb857a75397ea621b6e33933d4f3c6a54d322b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A NUL character or a lone surrogate in a user's fields is refused with `USER_INVALID` on every adapter, instead of reaching PostgreSQL and answering `STORE_FAILED` — a 503 for a database that is up. So is a login your own `password.normalize` function turns into one. A login holding one is nobody's: `signIn` answers `CREDENTIALS_INVALID`, `findByLogin` and `resetPassword.request` answer `null`, and no store is asked. `signOutEverywhere` reads an `except` that is no session id as none. A schema issue's path stops before a key holding one, so it never reaches a message. The conformance suite gains `users.edgeCharacters`: every other character, control characters and surrogate pairs included, must round-trip.
  
  A user MongoDB or the memory store already holds with such a character now gets `USER_INVALID` on any `update`, since the merged fields are validated whole: clean the field first.

- [#50](https://github.com/softistx/nxgt-janus/pull/50) [`69244f8`](https://github.com/softistx/nxgt-janus/commit/69244f8e7712f474876b3bbcd091481d14daaae5) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The roadmap names what comes next: one-time codes (by e-mail, and TOTP as a second factor), sending the e-mails with `@nxgt/janus-mail` and typed, translated default templates you can extend with a language or replace one by one, and signed webhooks. The vocabulary gains a **one-time code** row.

## 0.2.0

### Minor Changes

- [#49](https://github.com/softistx/nxgt-janus/pull/49) [`579ff03`](https://github.com/softistx/nxgt-janus/commit/579ff03d84809d7f1e1bf8f4c32ce5fe76b0aa9a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Breaking: an object type's keys are `related` and `permits`**, Keto's OPL words — `relations` and `permissions` are renamed, nothing else changes. Rules stay strings, typed and completed by your editor as before.
  
  ```ts
  defineModel({
    subjects: auth.types,
    types: {
      team: {
        related: { members: ['staff', 'team#members'], leads: ['staff'] },
        permits: { manage: ['leads'], view: ['members', 'manage'] },
      },
      record: {
        related: { doctors: fromField('doctorId', 'staff'), teams: ['team'] },
        permits: {
          view: ['doctors', 'teams->view'],
          edit: [when('doctors', (ctx: { onShift: boolean }) => ctx.onShift)],
        },
      },
    },
  });
  ```
  
  **Migrating**: rename the two keys on every object type — `relations:` → `related:`, `permissions:` → `permits:`. The old keys are refused, at compile time (`team.relations is now related: rename the key`) and with a `TypeError` from JavaScript (`defineModel: types.team.relations is now related: rename the key`). Plural relation names — `members`, `owners`, `teams` — are the convention of the docs, not a rule; `can`, `list`, `grant` and `revoke` take the names you declare.
  
  An unknown key now reads `types.<type>.<key> is not a key of an object type: related or permits`. Run-time messages name the new keys: `types.<type>.related.<relation>`, `types.<type>.permits.<permission>`. An arrow through a relation that can hold a subject set (`teams: ['team', 'team#members']`, then `'teams->view'`) was refused by `defineModel` when it ran; it is now a compile error too.

### Patch Changes

- [#41](https://github.com/softistx/nxgt-janus/pull/41) [`db8bcaf`](https://github.com/softistx/nxgt-janus/commit/db8bcafb4284fda9a6609207658e17f80c16a5aa) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `@nxgt/janus/conformance`: `sessions.deleteUser` asks the store first whether it still holds the session that lapsed, and expects `deleteUserSessions` to count it only then — 3, or 2 when the store already expired it. A store with its own expiry, a Redis key TTL, drops a lapsed session as soon as it lapses, which the port already allowed. A store that holds it and miscounts still fails.

- [#45](https://github.com/softistx/nxgt-janus/pull/45) [`67106ed`](https://github.com/softistx/nxgt-janus/commit/67106ed205eaa8725e18b08f928288ff03d867a0) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `LOGIN_TAKEN`: the message no longer quotes the login — `insertUser: the login is taken by another patient` — as a message never carries a value, and an e-mail in a log line is personal data. `error.login` and `error.userType` still name it.
  
  **For adapter authors:** `@nxgt/janus/conformance` now checks that a login conflict's message does not quote the login. An adapter that copied the old wording fails `users` until its message drops the value.

- [#44](https://github.com/softistx/nxgt-janus/pull/44) [`506075f`](https://github.com/softistx/nxgt-janus/commit/506075ff9eb11f7bb49bcde5cfd5dfe2ddf11e5d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the vocabulary names a **kit** — a package that opens the connections and wires adapters and integrations into one object, as `@nxgt/janus-kit` does.

## 0.1.3

### Patch Changes

- [#32](https://github.com/softistx/nxgt-janus/pull/32) [`fe5bbfd`](https://github.com/softistx/nxgt-janus/commit/fe5bbfd26bad216941d8743541f579ea485d81b1) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `list()` offers its permission to your editor: it completed nothing, because its reversibility check was intersected with the whole union of names. It now offers the names `list()` can answer — those reaching no `fromField` without a `lookup` — and refuses the others with the same message.

- [#30](https://github.com/softistx/nxgt-janus/pull/30) [`cfe8524`](https://github.com/softistx/nxgt-janus/commit/cfe8524656fecbc21ec52f7f3a2703ed17f92bbb) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A permission's rules no longer offer or accept the permission's own name: `view: ['view']` was completed by your editor, compiled, and failed when `defineModel` ran. It is now a compile error, and a rule still names any other permission of the same type.

- [#33](https://github.com/softistx/nxgt-janus/pull/33) [`4d9ed5f`](https://github.com/softistx/nxgt-janus/commit/4d9ed5f2045efa4f6b0bd2ef09082f3f885eace1) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A key other than `relations` and `permissions` on an object type of `defineModel` — `permission:`, singular — is a compile error. It compiled, and was refused only when `defineModel` ran.

## 0.1.2

### Patch Changes

- [#28](https://github.com/softistx/nxgt-janus/pull/28) [`319c940`](https://github.com/softistx/nxgt-janus/commit/319c9404d2196a8e10ced64439d161a78b0ddd0f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `defineModel` is completed by your editor: subject types and subject sets in a relation, subject types in `fromField`, and relations, permissions and arrows in a rule and in `when`. A wrong name is still refused, and the error now lists the names it could have been — with "Did you mean" when one is close. `ModelTypesOf` is exported, as the type of what a model's `types` may hold.

## 0.1.1

### Patch Changes

- [#24](https://github.com/softistx/nxgt-janus/pull/24) [`2f6f326`](https://github.com/softistx/nxgt-janus/commit/2f6f326c458665418e8ed4597c33eab5192be7e6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Identities and permissions are each usable alone, and it is now measured:
  importing `@nxgt/janus/permissions` loads no identity code, and importing
  `@nxgt/janus` loads no permission engine. The README opens with the three ways
  to use the package — identities only, permissions only, both — and the guides
  share one vocabulary, defined in `docs/guide/vocabulary.md`.
  
  Two messages now use those words: `janus: pass either user (one user type) or
  users (several user types), …`, and `defineModel: subjects must be an array of
  subject type names — auth.types from janus(), or your own`, which no longer
  suggests that permissions need `janus()`.

## 0.1.0

### Minor Changes

- [#22](https://github.com/softistx/nxgt-janus/pull/22) [`e14809e`](https://github.com/softistx/nxgt-janus/commit/e14809e2737934c73a21b2dd33dd667bc73df564) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The first public release.
