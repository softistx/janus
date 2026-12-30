# @nxgt/janus-mongo

## 0.40.1

### Patch Changes

- [#1249](https://github.com/softistx/janus/pull/1249) [`f72f1ea`](https://github.com/softistx/janus/commit/f72f1eacc6f5171f8e8166fd4159fb3d41e55c5d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The type declarations now resolve under `"moduleResolution": "nodenext"` (and
  `"node16"`) as well as `"bundler"`: their relative imports carry the `.js` Node
  needs. Declaration maps (`.d.ts.map`) no longer ship. The API does not change,
  and there is nothing to adapt.
  
  `@softistx/mail` and `@softistx/telemetry` do not yet ship declarations that
  resolve under `nodenext`: with `janus-mail` or `janus-telemetry`, keep
  `bundler` if `skipLibCheck` is off.
- Updated dependencies [[`f72f1ea`](https://github.com/softistx/janus/commit/f72f1eacc6f5171f8e8166fd4159fb3d41e55c5d)]:
  - @softistx/janus@0.102.1

## 0.40.0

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

### Patch Changes

- Updated dependencies [[`7826cf6`](https://github.com/softistx/janus/commit/7826cf6131936746538ae9ee5356f84627a420b6)]:
  - @softistx/janus@0.102.0

## 0.39.2

### Patch Changes

- Updated dependencies [[`6337a68`](https://github.com/softistx/janus/commit/6337a68c1ef81392be40f30f8d73f2c866ebe275)]:
  - @softistx/janus@0.101.0

## 0.39.1

### Patch Changes

- Updated dependencies [[`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4), [`c21041b`](https://github.com/softistx/janus/commit/c21041b5fd4f89cefd81d4e20ead7445d014658f), [`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4)]:
  - @softistx/janus@0.100.0

## 0.39.0

### Minor Changes

- [#1214](https://github.com/softistx/janus/pull/1214) [`cd3e22d`](https://github.com/softistx/janus/commit/cd3e22d014711cfd7c27f4c52bce1f74dbd71dce) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The `@softistx/mongo` peer floor rises from 0.27.0 to 0.30.1 (peer
  `>=0.30.1 <1`): 0.30.1 is the oldest version registry.npmjs.org holds, so no
  older one could be installed or tested. Upgrade `@softistx/mongo` to 0.30.1 or
  later. No code changes.

## 0.38.0

### Minor Changes

- [`0ec4175`](https://github.com/softistx/janus/commit/0ec417594f4a9b8b2531472aec58ada2c4517a44) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept the MongoDB Node driver 8: the `mongodb` peer is now `>=7.0.0 <9`.
  Driver 7 keeps working.
  
  Driver 8 needs `@softistx/mongo` 0.36.0 or later, the first version that accepts
  it, and Node 22.24 or later. Two things change for your own code on driver 8:
  `bson` 7 values are rejected with `BSONVersionError`, so import `ObjectId` and
  the like from `mongodb`; and `createIndexes` sends every index option to the
  server, so a misspelt one in your own `defineCollection` indexes, ignored
  before, is now refused.

## 0.37.1

### Patch Changes

- Updated dependencies [[`d1098c5`](https://github.com/softistx/janus/commit/d1098c5b860144048da22348c8c6418471589cbe)]:
  - @softistx/janus@0.99.0

## 0.37.0

### Minor Changes

- [#1198](https://github.com/softistx/janus/pull/1198) [`7ec09fd`](https://github.com/softistx/janus/commit/7ec09fdf2c5185b3bead8cd39e62e6cccb92ab0b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Search users by a fragment typed anywhere inside their login or name: `auth.list({ search })` and `auth.count({ search })`. The text is folded (accents, case, ligatures) and split into at most 4 words; each word must occur inside a login or the display name, and the words are ANDed in any order (`'lace ada'` finds `Ada Lovelace`, `'artin'` finds `martin@example.test`). Additive: `emailPrefix` and `namePrefix` are unchanged, and all the filters given must hold. It is a scan, not an index range, so it needs no migration or `syncMongoStores` run. A store of your own gains `UserFilter.search` (folded words) and two conformance cases, `users.search` and `users.search.literal`; the core exports `foldSearch`, `searchPattern` and `MAX_SEARCH_WORDS` to help. The memory store, `@softistx/janus-mongo` and `@softistx/janus-drizzle` implement it; upgrade the adapters with the core, since an adapter that ignores `search` lists everyone.

### Patch Changes

- Updated dependencies [[`7ec09fd`](https://github.com/softistx/janus/commit/7ec09fdf2c5185b3bead8cd39e62e6cccb92ab0b)]:
  - @softistx/janus@0.98.0

## 0.36.5

### Patch Changes

- Updated dependencies [[`74f98cf`](https://github.com/softistx/janus/commit/74f98cf79fdb520f63a059da512f4925d441dcbb)]:
  - @softistx/janus@0.97.0

## 0.36.4

### Patch Changes

- Updated dependencies [[`90870e6`](https://github.com/softistx/janus/commit/90870e6d47f9334ce27c5b7c407602d53cb65c07)]:
  - @softistx/janus@0.96.0

## 0.36.3

### Patch Changes

- Updated dependencies [[`29e44f7`](https://github.com/softistx/janus/commit/29e44f71f553cc20abad0dbe3f220f59b444972c)]:
  - @softistx/janus@0.95.0

## 0.36.2

### Patch Changes

- [#1180](https://github.com/softistx/janus/pull/1180) [`5fca848`](https://github.com/softistx/janus/commit/5fca848ff32dddf86d5114b60994505676399d0d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `SessionStore.reauthenticateSession(id, at, amr?)` now merges instead of overwriting: `authenticatedAt` becomes the later of the stored stamp and `at`, and `amr` is added to the stored methods (a set union that keeps their order). Two confirmations racing on one session, such as a `sessions.reauthenticate` and a step-up confirm, can no longer lower the stamp or drop a method the other proved. `@softistx/janus-mongo` merges in one `findOneAndUpdate` (`$max` on `authenticatedAt`, `$addToSet` with `$each` on `amr`), `@softistx/janus-drizzle` with `greatest()` and an array union in one `UPDATE`, `@softistx/janus-redis` in its Lua script, and the in-memory store the same way. The conformance suite gains `sessions.reauthenticateMerge`, which an adapter of your own must now pass: merge inside the write, never read, merge and write back (see the adapters guide and the troubleshooting entry).
- Updated dependencies [[`5fca848`](https://github.com/softistx/janus/commit/5fca848ff32dddf86d5114b60994505676399d0d)]:
  - @softistx/janus@0.94.0

## 0.36.1

### Patch Changes

- Updated dependencies [[`73fd292`](https://github.com/softistx/janus/commit/73fd29213c5ec8366a2be61be78f94ebf54ba590)]:
  - @softistx/janus@0.93.0

## 0.36.0

### Minor Changes

- [#1172](https://github.com/softistx/janus/pull/1172) [`398b5a1`](https://github.com/softistx/janus/commit/398b5a1c5091f34be5b6beca8910e500260a9ee6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Passkeys registered under several rpIds in one instance. `passkeys.legacyRpIds` lists the relying parties of credentials imported from another instance (`{ rpId, origins, relatedOrigins? }`, assertion only); a `PasskeyRecord` may carry `rpId` and `userHandle`, and `passkeys.signInOptions({ rpId })` issues the first-factor challenge for a listed relying party. A legacy credential signs in only on its entry's origins, with its own rpId hash and stored user handle, and is refused for registration, step-up and the second factor, and once its entry is removed. A record without `rpId` behaves as before. `Passkey.rpId` shows on a listed legacy passkey. The Mongo adapter stores the two optional fields; the Drizzle `passkeys` table gains the nullable `rp_id` and `user_handle` columns (apply `alter table passkeys add column rp_id text, add column user_handle text` before deploying).

### Patch Changes

- Updated dependencies [[`398b5a1`](https://github.com/softistx/janus/commit/398b5a1c5091f34be5b6beca8910e500260a9ee6)]:
  - @softistx/janus@0.92.0

## 0.35.9

### Patch Changes

- Updated dependencies [[`5b47c71`](https://github.com/softistx/janus/commit/5b47c7108c65775256178c22e9d3b08033bb2968)]:
  - @softistx/janus@0.91.0

## 0.35.8

### Patch Changes

- Updated dependencies [[`b834a9f`](https://github.com/softistx/janus/commit/b834a9f76d7e7dc406b0c363ad18aa9ce0ae481a)]:
  - @softistx/janus@0.90.0

## 0.35.7

### Patch Changes

- [#1132](https://github.com/softistx/janus/pull/1132) [`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Publish on npmjs with public access: no token or scope mapping is needed to install. The published tarballs no longer carry the declaration files of the conformance fixtures.
- Updated dependencies [[`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549)]:
  - @softistx/janus@0.89.3

## 0.35.6

### Patch Changes

- Updated dependencies [[`55e35a3`](https://github.com/softistx/janus/commit/55e35a3acdac04142a0892775adf6fadbe90894e)]:
  - @softistx/janus@0.89.0

## 0.35.5

### Patch Changes

- Updated dependencies [[`3c3a6a8`](https://github.com/softistx/janus/commit/3c3a6a8760f7f46293a28bd19dce4f41201c0b28)]:
  - @softistx/janus@0.88.0

## 0.35.4

### Patch Changes

- Updated dependencies [[`a729972`](https://github.com/softistx/janus/commit/a729972295c2a399ddade144c9ef16da89fbf82b)]:
  - @softistx/janus@0.87.0

## 0.35.3

### Patch Changes

- Updated dependencies [[`314f05c`](https://github.com/softistx/janus/commit/314f05cdddd0365c8469d488bbd0f6767d60a5e8)]:
  - @softistx/janus@0.86.0

## 0.35.2

### Patch Changes

- Updated dependencies [[`850d308`](https://github.com/softistx/janus/commit/850d308eb6c1ca3843321b53b2ee3a2743decd8b)]:
  - @softistx/janus@0.85.0

## 0.35.1

### Patch Changes

- Updated dependencies [[`6865ebb`](https://github.com/softistx/janus/commit/6865ebb0cbbd7145a25cac65b21016507b2a4f6a)]:
  - @softistx/janus@0.84.0

## 0.35.0

### Minor Changes

- [#1072](https://github.com/softistx/janus/pull/1072) [`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Edit and replace a service key without losing its owner's integrations. `apiKeys.updateOwned(current, owner, id, { name?, scopes?, details? })` changes a standing service key, token and expiry kept. `apiKeys.rotateOwned(current, owner, id, { lifetime, grace?, name?, scopes?, details? })` inserts a new key (the overrides apply to it only) and ends the old one: at once for `grace` `0` or absent, otherwise at the earlier of its expiry and now plus `grace`, with the new key's id in the old key's `replacedBy`. A key in grace still counts against `service.maxActive` (the key being rotated excepted, so live tokens stay at most `maxActive` plus one), and a new `service.maxGrace` (default `'7d'`) caps `grace`, a longer one being refused `API_KEY_INVALID` with `field: 'grace'`; a replaced key is not in `expiring`. An edit cannot land on a replaced key: `updateApiKey` answers `null` for one. A new 409 `API_KEY_NOT_STANDING` answers a key that is revoked, lapsed or already replaced, and two concurrent rotations of one key leave one winner. Both calls need the new optional store capability `updateApiKey` (`ApiKeyUpdateMethods`), with `update` conformance cases and `ApiKeyStoreCapabilities.update`; the memory and MongoDB stores have it, and `@softistx/janus-kit`'s `KitApiKeyStore` includes it. `@softistx/janus-drizzle` stores it in a new nullable `replaced_by` column: run `alter table api_keys add column replaced_by text collate "C";` (see its migration guide). `@softistx/janus-hono`, `@softistx/janus-graphql` and `@softistx/janus-telemetry` know the new error code. The `createService`, `updateOwned` and `rotateOwned` messages now name their own call. User keys are not covered yet.

### Patch Changes

- Updated dependencies [[`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188)]:
  - @softistx/janus@0.83.0

## 0.34.0

### Minor Changes

- [#1064](https://github.com/softistx/janus/pull/1064) [`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Keep the proof of a phone for a user type signing in with a code sent to its phone ([#1063](https://github.com/softistx/janus/issues/1063)). `@softistx/janus-mongo`'s users store keeps `phoneVerifiedAt` and declares `users.phoneProof: true`; with a phone type, run `syncMongoStores` before deploying, so the validator accepts the field. `@softistx/janus-drizzle` keeps it over `defineJanusTables({ phone: true })`, whose `users` gains the nullable `phone_verified_at` column (a migration: `ALTER TABLE "users" ADD COLUMN "phone_verified_at" timestamp(3) with time zone`); the default tables are unchanged and need no migration.

### Patch Changes

- Updated dependencies [[`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a)]:
  - @softistx/janus@0.82.0

## 0.33.1

### Patch Changes

- Updated dependencies [[`85d4a44`](https://github.com/softistx/janus/commit/85d4a4466a67c3368acced541af9113d0d4fbc8e)]:
  - @softistx/janus@0.81.0

## 0.33.0

### Minor Changes

- [#996](https://github.com/softistx/nxgt-janus/pull/996) [`2b0dbe9`](https://github.com/softistx/nxgt-janus/commit/2b0dbe96c81b1f88e74588a84e65c45b3d9577fb) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `auth.secondFactor.passkeyOptions(challenge)`: it re-reads a second-factor challenge's `passkeyOptions` without counting an attempt or spending the challenge, so a front end that keeps only the challenge (a cookie) can ask for the options again. It refuses an unknown, spent or lapsed challenge (`TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED`) and a user with no passkey (`SECOND_FACTOR_NOT_ENROLLED`). It rests on the new optional `TokenStore.findToken(tokenHash, kind)`, a read that writes nothing, implemented by the memory, MongoDB, Drizzle and Redis stores and covered by a `tokens.findToken` conformance case; a store without it makes `passkeyOptions` throw `UNSUPPORTED`. [#994](https://github.com/softistx/nxgt-janus/issues/994)

### Patch Changes

- Updated dependencies [[`2b0dbe9`](https://github.com/softistx/nxgt-janus/commit/2b0dbe96c81b1f88e74588a84e65c45b3d9577fb)]:
  - @softistx/janus@0.80.0

## 0.32.1

### Patch Changes

- Updated dependencies [[`4fb5bcf`](https://github.com/softistx/nxgt-janus/commit/4fb5bcfb214d04e3c19abc7c28b5fb67ca29bf5d)]:
  - @softistx/janus@0.79.0

## 0.32.0

### Minor Changes

- [#971](https://github.com/softistx/nxgt-janus/pull/971) [`d28753d`](https://github.com/softistx/nxgt-janus/commit/d28753ddf3def371d68e660b06e0f88c52f147c3) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Service keys: API keys that belong to an object, outlive their creator and may never expire.
  
  - `@softistx/janus`: `apiKeys.createService(current, { name, owner, scopes, lifetime, details? })`, `listOwned(owner)` and `revokeOwned(owner, id)`, on instances configured with `apiKeys.service: { authorize, maxActive? }`. `'never'` is a `lifetimes` entry that only `createService` takes. A service key has no user (`ApiKeyRecord.userId` and `expiresAt` are nullable, `details` is new) and authenticates to `authenticate(request, { apiKey: true, service: true })` as `via: 'serviceKey'` (`ServiceKeyAuthenticated`); without the option it stays anonymous. New error `API_KEY_REFUSED` (403) when `authorize` says no. The exported conformance specs gain service-key cases; a custom `ApiKeyStore` must keep a null `userId`, a null `expiresAt` and `details`.
  - **Type-level break**: `ApiKey.userId` is now `Id | null` and `expiresAt` is `Date | null` on what `get` and `listBound` answer (a service key has neither), so a consumer that reads them needs a null check. `list`, `create` and `expiring` keep answering `UserApiKey`, with both set.
  - `@softistx/janus-mongo`, `@softistx/janus-drizzle`: store the new shape. **Apply before deploying**: Mongo runs `syncMongoApiKeys(db)` (the old validator refuses a service key; `createService` fails with `STORE_FAILED`); Drizzle applies a migration (`user_id` and `expires_at` nullable, a `details jsonb` column), without which every API-key read and insert fails with `STORE_FAILED`.
  - `@softistx/janus-oauth`: `bearerCaller({ …, serviceKeys: true })` answers a service key as `kind: 'service-key'` with `userId: null`, `scopes`, `bound`, `lastUsedAt` and `details`.
  - `@softistx/janus-graphql`: `useJanus({ apiKey: 'service' })` accepts service keys; `principal()` may answer `via: 'serviceKey'`, and the user guards answer it `FORBIDDEN` (403, `extensions.reason: "serviceKey"`). `boundApiKeys` and `revokeApiKey` treat a service key as not found.
  - `@softistx/janus-telemetry`: knows the `API_KEY_REFUSED` code.

### Patch Changes

- Updated dependencies [[`d28753d`](https://github.com/softistx/nxgt-janus/commit/d28753ddf3def371d68e660b06e0f88c52f147c3), [`84c83a9`](https://github.com/softistx/nxgt-janus/commit/84c83a9f1c169584b378ec62ba26331911ca0306)]:
  - @softistx/janus@0.78.0

## 0.31.3

### Patch Changes

- Updated dependencies [[`43fea1d`](https://github.com/softistx/nxgt-janus/commit/43fea1d89aee68d530ec6dcfbca467f43111e8aa)]:
  - @softistx/janus@0.77.0

## 0.31.2

### Patch Changes

- Updated dependencies [[`6c8f694`](https://github.com/softistx/nxgt-janus/commit/6c8f694068c68f763329089fb7b35f5a506da395), [`4729f1c`](https://github.com/softistx/nxgt-janus/commit/4729f1c5e7ad4844c10dfd4564cbfbf3fe1d96e7)]:
  - @softistx/janus@0.76.0

## 0.31.1

### Patch Changes

- Updated dependencies [[`49dcac4`](https://github.com/softistx/nxgt-janus/commit/49dcac49cdb8bfb3202f7390faf7e763bc927765), [`894273f`](https://github.com/softistx/nxgt-janus/commit/894273ff1f6883a2e75531146eeb1ed147fee420)]:
  - @softistx/janus@0.75.0

## 0.31.0

### Minor Changes

- [#934](https://github.com/softistx/nxgt-janus/pull/934) [`554b1de`](https://github.com/softistx/nxgt-janus/commit/554b1de85689324f39aeb35929ea080fe82016e7) Thanks [@SteveGT96](https://github.com/SteveGT96)! - feat(janus): add `auth.social.countLinks({ provider })`, backed by the optional `SocialLinkStore.countSocialLinks(provider)` of the memory, MongoDB (partition-aware) and Drizzle stores, so an app can refuse deleting a provider users are still linked through. [#930](https://github.com/softistx/nxgt-janus/issues/930)

### Patch Changes

- Updated dependencies [[`554b1de`](https://github.com/softistx/nxgt-janus/commit/554b1de85689324f39aeb35929ea080fe82016e7)]:
  - @softistx/janus@0.74.0

## 0.30.3

### Patch Changes

- [#935](https://github.com/softistx/nxgt-janus/pull/935) [`d116dec`](https://github.com/softistx/nxgt-janus/commit/d116decfbb9d431e459e008cca9a8cc6add09ae6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - publish to registry.npmjs.org, public; README install section
- Updated dependencies [[`22938c0`](https://github.com/softistx/nxgt-janus/commit/22938c0fdcbe3e90c6f8e8ae5e8efa4d38e970fd)]:
  - @softistx/janus@0.73.1

## 0.30.2

### Patch Changes

- Updated dependencies [[`c08989d`](https://github.com/softistx/nxgt-janus/commit/c08989dc80995a42b037c17f5273c29970370b6a)]:
  - @softistx/janus@0.73.0

## 0.30.1

### Patch Changes

- Updated dependencies [[`484100e`](https://github.com/softistx/nxgt-janus/commit/484100eb5b6fd10fc3b7f3278caf9bdf6bf2072b)]:
  - @softistx/janus@0.72.0

## 0.30.0

### Minor Changes

- [#908](https://github.com/softistx/nxgt-janus/pull/908) [`ff9d162`](https://github.com/softistx/nxgt-janus/commit/ff9d162c77b0be6c6703a0ea6d3c156f54692782) Thanks [@SteveGT96](https://github.com/SteveGT96)! - feat(janus): record the authentication methods a session proved ([#889](https://github.com/softistx/nxgt-janus/issues/889)). `SessionRecord.amr` holds the RFC 8176 methods of the sign-in (`pwd`, `otp`, `hwk` + `user`, `fed`, `mfa` once a second factor is proved), extended by each `stepUp.confirm` and `stepUp.confirmPasskey`; `Session.amr` carries it on `authenticate` and every `SignedIn`, beside `authenticatedAt`, the time of the last proof. `AMR` (the mapping) and `isMultiFactor(session)` are exported. A session stored before reads `amr: []`.
  
  Additive. A store of your own: `SessionRecord.amr` and `TokenRecord.amr` (a second-factor challenge carries its first factor's methods; a store that drops it loses only those) are optional and `reauthenticateSession(id, at, amr?)` replaces it when given; the conformance suite has a case (`sessions.amr`). `@softistx/janus-drizzle` needs `ALTER TABLE "sessions" ADD COLUMN "amr" text[]; ALTER TABLE "tokens" ADD COLUMN "amr" text[];` (see its migrations guide); Mongo needs `syncMongoStores(db)` run before deploying (its validators are strict and now list `amr` on sessions and tokens); Redis needs nothing. A second-factor challenge issued before the upgrade loses its first-factor methods, harmlessly, within its short TTL.

### Patch Changes

- Updated dependencies [[`ff9d162`](https://github.com/softistx/nxgt-janus/commit/ff9d162c77b0be6c6703a0ea6d3c156f54692782)]:
  - @softistx/janus@0.71.0

## 0.29.4

### Patch Changes

- Updated dependencies [[`fc6a247`](https://github.com/softistx/nxgt-janus/commit/fc6a24794c31ad9037ce8996d1eb6e17d7e52218)]:
  - @softistx/janus@0.70.0

## 0.29.3

### Patch Changes

- Updated dependencies [[`66fcbe0`](https://github.com/softistx/nxgt-janus/commit/66fcbe0600adb3dbb3715a0a17ec89fa657f7936), [`9dbdfd5`](https://github.com/softistx/nxgt-janus/commit/9dbdfd588b80ec5c2d6172284cc6551ec617dfb0)]:
  - @softistx/janus@0.69.0

## 0.29.2

### Patch Changes

- Updated dependencies [[`d521348`](https://github.com/softistx/nxgt-janus/commit/d521348143c93d2dea80dc115adfb640baf5278a)]:
  - @softistx/janus@0.68.0

## 0.29.1

### Patch Changes

- Updated dependencies [[`3cd8a84`](https://github.com/softistx/nxgt-janus/commit/3cd8a8462932b8a4015886bcb54c9289b74bc62e)]:
  - @softistx/janus@0.67.0

## 0.29.0

### Minor Changes

- [#848](https://github.com/softistx/nxgt-janus/pull/848) [`32d6288`](https://github.com/softistx/nxgt-janus/commit/32d6288c7538d9716d630f66fb84e63ce8dea046) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Search users by display name: `auth.list({ namePrefix })` and `auth.count({ namePrefix })` keep the users whose name starts with the prefix, case-insensitively and as plain text, beside `emailPrefix` (both must hold). The cursor is the last id, as with `emailPrefix`: pass the same filters with every page. The name is the schema field `displayName` names (`name` when absent), folded by the core (NFKC, lowercase, white space collapsed, first 128 characters) into a new optional `nameKey` on the user record, and searched from an index: `(type, nameKey)` in `@softistx/janus-mongo` (created by `syncMongoStores`) and `users_type_name_key` over a new nullable `name_key` column in `@softistx/janus-drizzle` (**a migration is needed**, and a backfill for users written before). A store of your own gains `UserFilter.namePrefix`, `UserRecord.nameKey` and `UserPatch.nameKey`, and two conformance cases (`users.namePrefix`, `users.nameKeySlot`) carry them; upgrade the adapters with the core, since an adapter that ignores `namePrefix` lists everyone.

### Patch Changes

- Updated dependencies [[`32d6288`](https://github.com/softistx/nxgt-janus/commit/32d6288c7538d9716d630f66fb84e63ce8dea046)]:
  - @softistx/janus@0.66.0

## 0.28.3

### Patch Changes

- [#825](https://github.com/softistx/nxgt-janus/pull/825) [`ef1688a`](https://github.com/softistx/nxgt-janus/commit/ef1688add10a3bbdaf08955ccd3ff14fefb53f75) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Report a bad `Db`'s type, never its value. The wiring and purge errors of `createMongoOAuth`, `createMongoSigningKeys`, `purgeMongoOAuthPartition` and `purgeMongoStoresPartition` now say `(got <typeof db>)` and refuse any value without a `collection` function, so a connection string passed by mistake never reaches a log.
- Updated dependencies [[`8df5702`](https://github.com/softistx/nxgt-janus/commit/8df570286ff6b872b447cd623da576f9e423c409)]:
  - @softistx/janus@0.65.0

## 0.28.2

### Patch Changes

- [#779](https://github.com/softistx/nxgt-janus/pull/779) [`97acd77`](https://github.com/softistx/nxgt-janus/commit/97acd77293a600aee438bc57cc819b265180ea60) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Declarations are now emitted by TypeScript 7.

## 0.28.1

### Patch Changes

- Updated dependencies [[`a7722d0`](https://github.com/softistx/nxgt-janus/commit/a7722d0c785e9f3f8cff4fa6d3549ad3d893f1b8)]:
  - @softistx/janus@0.64.0

## 0.28.0

### Minor Changes

- [#768](https://github.com/softistx/nxgt-janus/pull/768) [`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `createMongoApiKeys` implements the `userBound` capability
  (`listUserBoundApiKeys`): one user's keys of a bound object, or the unbound
  ones, through the `userId` index, so `apiKeys.list(user, { bound })` is one
  read. It needs a `@softistx/janus` with `apiKeys.get` and that capability.

### Patch Changes

- Updated dependencies [[`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c)]:
  - @softistx/janus@0.63.0

## 0.27.3

### Patch Changes

- Updated dependencies [[`65505b7`](https://github.com/softistx/nxgt-janus/commit/65505b7a1d060365bb970d0114893c2989f71539)]:
  - @softistx/janus@0.62.0

## 0.27.2

### Patch Changes

- [#759](https://github.com/softistx/nxgt-janus/pull/759) [`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Install from npm.softistx.com; published to npm.softistx.com and GitHub Packages.
- Updated dependencies [[`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659)]:
  - @softistx/janus@0.61.1

## 0.27.1

### Patch Changes

- Updated dependencies [[`bf857ba`](https://github.com/softistx/nxgt-janus/commit/bf857ba7e89d42553d095c16f3c46743e3dd597f)]:
  - @softistx/janus@0.61.0

## 0.27.0

### Minor Changes

- [#734](https://github.com/softistx/nxgt-janus/pull/734) [`7b318e2`](https://github.com/softistx/nxgt-janus/commit/7b318e2aa685e147cf2b03fc23b7a5e9ea0077f7) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Scoped and bound API keys, and expiry notices. `apiKeys.create` takes optional `scopes` (1 to 32 OAuth scope tokens) and a `bound` object (`{ type, id }`), stored with the key and answered on the key principal (`principal.scopes`, `principal.bound`, `null` when unset) for the application to enforce. `apiKeys.listBound(object, page?)` and `apiKeys.revokeAllBound(user, object)` list and revoke the keys bound to one object; `apiKeys.expiring({ within })` and `apiKeys.markExpiryNotified(id)` let a sweep warn a user once before a key lapses. They rest on two optional `ApiKeyStore` capabilities, `bound` (`listBoundApiKeys`, `revokeBoundApiKeys`) and `expiryNotice` (`listExpiringApiKeys`, `markApiKeyExpiryNotified`), with their conformance cases, skipped for a store without them; using one on such a store is a `TypeError`. Keys created without scopes or bound are stored and answered as before; an `ApiKey` or `KeyAuthenticated` built by hand (a test double) adds `scopes` and `bound`, `null` when unset. `ApiKeyStore` now extends `ApiKeyStoreBase` with the two capabilities optional: an adapter that has one implements `ApiKeyStore, ApiKeyBoundMethods` to have the pair checked. `createMongoApiKeys` has both capabilities and a new partial `bound` index: run `syncMongoApiKeys(db)` before deploying, since the validator the previous sync wrote refuses the new fields (`STORE_FAILED`, `Document failed validation`) until it does.

### Patch Changes

- Updated dependencies [[`7b318e2`](https://github.com/softistx/nxgt-janus/commit/7b318e2aa685e147cf2b03fc23b7a5e9ea0077f7), [`6b0e8d1`](https://github.com/softistx/nxgt-janus/commit/6b0e8d1437134794e053b6297f68e344f8c85e62)]:
  - @softistx/janus@0.60.0

## 0.26.0

### Minor Changes

- [#724](https://github.com/softistx/nxgt-janus/pull/724) [`6526e13`](https://github.com/softistx/nxgt-janus/commit/6526e135ca4983c0e4eeffba8b3ad61a49bd86f2) Thanks [@SteveGT96](https://github.com/SteveGT96)! - List and revoke one user's sessions at the auth level. `auth.sessions.list(user)` answers the standing sessions (`id`, `createdAt`, `authenticatedAt`, `expiresAt`, `device?`, `lastUsedAt?`), newest first; `auth.sessions.revoke(user, sessionId)` ends one and answers `false` for a session that is not the user's. Any sign-in takes `{ deviceLabel }` (a user agent, say), recorded as `device`; `authenticate` sets `lastUsedAt` when it renews a session. The `SessionStore` port gains the optional `listUserSessions(userId, now)` and a third, optional `lastUsedAt` argument on `extendSession`; the Mongo, Drizzle and Redis adapters implement both. `janus-drizzle` needs a migration: two nullable columns on `sessions` (`device`, `last_used_at`). Records written before keep listing. `sessions` is now a reserved user type name, like the other keys of the `janus()` answer.

- [#726](https://github.com/softistx/nxgt-janus/pull/726) [`75c2914`](https://github.com/softistx/nxgt-janus/commit/75c2914b4385713063ccbe46d2281428277205b2) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Search users by e-mail prefix and count them. `list({ emailPrefix })` keeps the users whose e-mail starts with the prefix (case-insensitive, plain text, answered from the logins index in the memory, MongoDB and PostgreSQL stores), and the new `count({ emailPrefix? })` answers the total apart from the page. Store authors: `UserPageRequest` gains an optional `loginPrefix` (now `UserFilter`'s) and `UserStore` gains `countUsers(filter)`, which every store must answer; the conformance suite covers both, with `.`, `+`, `%`, `_` and `\` in the prefix.

### Patch Changes

- Updated dependencies [[`6526e13`](https://github.com/softistx/nxgt-janus/commit/6526e135ca4983c0e4eeffba8b3ad61a49bd86f2), [`75c2914`](https://github.com/softistx/nxgt-janus/commit/75c2914b4385713063ccbe46d2281428277205b2), [`0f3f0e5`](https://github.com/softistx/nxgt-janus/commit/0f3f0e5816dc7dfce8d148f0dfaeced5f32b8160)]:
  - @softistx/janus@0.59.0

## 0.25.0

### Minor Changes

- [#711](https://github.com/softistx/nxgt-janus/pull/711) [`f66c326`](https://github.com/softistx/nxgt-janus/commit/f66c3269bbb684b2b182cd255acfe0fbf86a5017) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add destructive, idempotent partition purges: `purgeMongoOAuthPartition(db, { partition, signingKeys? })` removes a partition's clients, requests, codes, grants, access tokens, refresh tokens and signing keys, and `purgeMongoStoresPartition(db, { partition })` / `purgeMongoInvitationsPartition(db, { partition, collection? })` its users, sessions, tokens, social links, passkeys and invitations. Each answers the count deleted per collection, refuses a missing or empty `partition`, and never touches the default layout or another partition.

## 0.24.1

### Patch Changes

- Updated dependencies [[`3cc1970`](https://github.com/softistx/nxgt-janus/commit/3cc1970c3c02644557b4c905e324d644aa0df61c)]:
  - @softistx/janus@0.58.0

## 0.24.0

### Minor Changes

- [#695](https://github.com/softistx/nxgt-janus/pull/695) [`c9fb89d`](https://github.com/softistx/nxgt-janus/commit/c9fb89d84a185790f674acc676558d6d1aa2150a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `verifyEmail.confirm(token, { user })`, on each type and at the root, binds the confirmation to one user: a token issued to another user is `TOKEN_UNKNOWN`, is not spent and writes nothing. `TokenStore.consumeToken` takes an optional fourth `userId` that is part of the atomic spend; the memory, MongoDB, Drizzle and Redis stores and the conformance suite implement it.

### Patch Changes

- Updated dependencies [[`8422bd9`](https://github.com/softistx/nxgt-janus/commit/8422bd907dc35632bce7486dff8a204ba9296f05), [`c9fb89d`](https://github.com/softistx/nxgt-janus/commit/c9fb89d84a185790f674acc676558d6d1aa2150a)]:
  - @softistx/janus@0.57.0

## 0.23.4

### Patch Changes

- Updated dependencies [[`75c2628`](https://github.com/softistx/nxgt-janus/commit/75c2628a9a00706f857c2b49ab8f22d9bbd24bcf)]:
  - @softistx/janus@0.56.0

## 0.23.3

### Patch Changes

- Updated dependencies [[`6d88c18`](https://github.com/softistx/nxgt-janus/commit/6d88c18990daf2763cd7bfa48a39c8f7ba25f063)]:
  - @softistx/janus@0.55.0

## 0.23.2

### Patch Changes

- [#673](https://github.com/softistx/nxgt-janus/pull/673) [`ef5450e`](https://github.com/softistx/nxgt-janus/commit/ef5450eb52ffa159540379cdfb152ab3e775f57a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Type `createMongoStores(db)` with its `passkeys` slot present (`JanusStores & { readonly passkeys: PasskeyStore }`), as the runtime always fills it, so passing it to a configuration that needs a passkey store no longer requires an intersection cast.
- Updated dependencies [[`d0f2604`](https://github.com/softistx/nxgt-janus/commit/d0f2604bb71e947bc0612d65a8ed78217c35b74a), [`ef5450e`](https://github.com/softistx/nxgt-janus/commit/ef5450eb52ffa159540379cdfb152ab3e775f57a)]:
  - @softistx/janus@0.54.0

## 0.23.1

### Patch Changes

- Updated dependencies [[`2e43c66`](https://github.com/softistx/nxgt-janus/commit/2e43c66891cbfe6564183c794ec205168e78281b), [`7332dcf`](https://github.com/softistx/nxgt-janus/commit/7332dcf89946f18a7ba6b8cdbfd6cb18d650b28b)]:
  - @softistx/janus@0.53.0

## 0.23.0

### Minor Changes

- [#657](https://github.com/softistx/nxgt-janus/pull/657) [`51e05e5`](https://github.com/softistx/nxgt-janus/commit/51e05e53789f67ad0b1cccd565e2056134585a78) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Partitioned user stores: `createMongoStores(db, { partition })` and `createMongoInvitations(db, { partition })` keep several pools (one per issuer, say) in one database. Users, sessions, tokens, social links, passkeys and invitations live in `partitioned*` collections where every document carries its `partition` and every index leads with it, so the same e-mail is two users in two partitions and a credential id of one is not found from the other. Deploy with `syncMongoStoresPartitioned(db)` and `syncMongoInvitationsPartitioned(db)`. Without `partition` nothing changes: the default collections, keys and indexes are untouched.

### Patch Changes

- Updated dependencies [[`855ea05`](https://github.com/softistx/nxgt-janus/commit/855ea05e434c2361b21b986c88ab779e6375832d)]:
  - @softistx/janus@0.52.0

## 0.22.1

### Patch Changes

- [#626](https://github.com/softistx/nxgt-janus/pull/626) [`43e80ce`](https://github.com/softistx/nxgt-janus/commit/43e80cedb75be2b57ff2b0e22393bf762eeb09eb) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `createMongoInvitations` implements `findPendingInvitation`, one indexed read served by the existing `pendingUnique` index: no sync or upgrade step. Fixes [#624](https://github.com/softistx/nxgt-janus/issues/624)
- Updated dependencies [[`43e80ce`](https://github.com/softistx/nxgt-janus/commit/43e80cedb75be2b57ff2b0e22393bf762eeb09eb)]:
  - @softistx/janus@0.51.0

## 0.22.0

### Minor Changes

- [#612](https://github.com/softistx/nxgt-janus/pull/612) [`4d06e5e`](https://github.com/softistx/nxgt-janus/commit/4d06e5e12ec15bc59d7e99b4020593f88dd27ffc) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `syncMongoInvitations(db, { expiry })` takes `keepRevoked` (keeps revoked invitations) and `keepLapsed` (keeps lapsed pending ones) past the TTL, each independent of the other and of `keepAccepted`, so history imported with `importHistory` is not dropped 30 days after its `expiresAt`. With all three options the index drops nothing. **Run `syncMongoInvitations` with the new options**: the sync recreates the `expiry` index. Fixes [#599](https://github.com/softistx/nxgt-janus/issues/599).

### Patch Changes

- Updated dependencies [[`4d06e5e`](https://github.com/softistx/nxgt-janus/commit/4d06e5e12ec15bc59d7e99b4020593f88dd27ffc)]:
  - @softistx/janus@0.50.0

## 0.21.2

### Patch Changes

- [#611](https://github.com/softistx/nxgt-janus/pull/611) [`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The invitation store honours the `lapsed` filter of `list` and `count` (a `$nor` on pending and `expiresAt <= now`). Fixes [#598](https://github.com/softistx/nxgt-janus/issues/598)
- Updated dependencies [[`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268)]:
  - @softistx/janus@0.49.0

## 0.21.1

### Patch Changes

- Updated dependencies [[`55f2f3f`](https://github.com/softistx/nxgt-janus/commit/55f2f3f2a589cf11b25d6af7275e8cee231ea481), [`9570691`](https://github.com/softistx/nxgt-janus/commit/9570691233cf68b3fb986ae52692b7473f5a4ad7)]:
  - @softistx/janus@0.48.0

## 0.21.0

### Minor Changes

- [#590](https://github.com/softistx/nxgt-janus/pull/590) [`2bf2fcb`](https://github.com/softistx/nxgt-janus/commit/2bf2fcbd557caab29ccc716b0efc295e7901a915) Thanks [@SteveGT96](https://github.com/SteveGT96)! - One `invitations` block serves several user types, and a user type may have no password. `invitations.type` takes a user type or a **list** of them (list first the type older invitations were issued for: a stored invitation with no `type` reads as the first one listed); `invitations.issue` takes `type`, typed as the listed names (required with several, optional with one; at run time an absent or unlisted type is `INVITATION_INVALID` with `field: 'type'`), fixed at issue and kept by `resend` and `revoke`; `Invitation.type` and `InvitationPreview.type` answer it, and `create`, `beforeAccept` and `onAccepted` get it on `invitation`. One pending invitation still holds a scope and address across types. A stored type that is no longer configured is still listed but `preview` and `accept` answer `INVITATION_INVALID`. A type with no password can be invited (it needs an e-mail): `preview` answers `needsPassword: false`, `accept` ignores a `password` and makes or proves the user and signs them in, or answers `signIn` for a proved account. Wiring errors name the list (`must be a user type, or a non-empty list of distinct user types`, `is listed twice`), and the compile-time checks refuse a listed type that is unknown, has no e-mail or has a password login that is not the e-mail, an empty list and a name listed twice. The `InvitationStore` port gains an optional `InvitationRecord.type`, **stored as given, `null` included**: with several types `issue` reads the record back once and throws a `TypeError` when a store dropped it; the memory store and the conformance suite (`invitations.insert.type`) cover it. `@softistx/janus-mongo` stores `type` in its strict validator: **run `syncMongoInvitations` before deploying**. `@softistx/janus-drizzle` adds a nullable `invitations.type` column: **a migration is needed if you use invitations** (migrations guide, "To 0.19"). The GraphQL SDL (`@softistx/janus-graphql`) issues only single-type configurations until its own `type` argument lands ([#572](https://github.com/softistx/nxgt-janus/issues/572)). Fixes [#567](https://github.com/softistx/nxgt-janus/issues/567).

- [#589](https://github.com/softistx/nxgt-janus/pull/589) [`8e176af`](https://github.com/softistx/nxgt-janus/commit/8e176af2be6e5899efeaff59ba049c81187af9d8) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The invitation record says who revoked it and who last resent it. `invitations.revoke({ id, scope, by? })` and `invitations.resend({ id, scope, by? })` take `by`, the actor's user id (optional: existing calls keep working); `Invitation` gains `revokedBy` and `resentBy`, both `null` when not given or never done, and `resentBy` is the last resender (a resend naming nobody resets it to `null`). The `invitation.revoked` and `invitation.resent` events carry `by` when it was given. The `InvitationStore` port gains optional, additive `InvitationRecord.revokedBy` and `resentBy` (and the same keys on `InvitationPatch`); `createMemoryInvitations` and the conformance suite (`invitations.update.actors`) cover them. `@softistx/janus-mongo` stores both fields; documents stored before read as `null`. **Upgrading `@softistx/janus-mongo`: run `syncMongoInvitations` (or `syncAll`) before deploying** — the stored validator is strict (`additionalProperties: false`) and refuses an invitation write that carries the new fields until it runs. `@softistx/janus-drizzle` adds nullable `invitations.revoked_by` and `invitations.resent_by` columns: **a migration is needed if you use invitations** (see the migrations guide, "To 0.19"). **A custom `InvitationStore` must store and answer `revokedBy` and `resentBy`** (the conformance case `invitations.update.actors` checks it). `@softistx/janus-graphql` passes the signed-in user as `by` in `resendInvitation` and `revokeInvitation`, and `JanusInvitation` gains the nullable `revokedBy` and `resentBy`. Fixes [#566](https://github.com/softistx/nxgt-janus/issues/566).

- [#591](https://github.com/softistx/nxgt-janus/pull/591) [`6b2b94c`](https://github.com/softistx/nxgt-janus/commit/6b2b94cc4192b875aac437233d5bba05c2eb066e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - An invitation can be issued by the system, with no inviter. `invitations.issue({ …, invitedBy: null })` stores and answers `invitedBy: null` (a first administrator created from a script has no user to be the inviter); `invitedBy` stays required, so leaving it out is still a type error and `INVITATION_INVALID` (`field: 'invitedBy'`), never a silent system issue. `Invitation.invitedBy`, `InvitationRecord.invitedBy` and the `invitedBy` of the invitation events are now `Id | null`: **code that reads them must handle `null`**, and **a custom `InvitationStore` must store and return `null`** (the conformance case `invitations.insert.system` checks it). `@softistx/janus-mongo` accepts `null` in its collection schema: **run `syncMongoInvitations` (or `syncAll`) before deploying**, or an insert with `invitedBy: null` fails the stored validator. `@softistx/janus-drizzle` drops `NOT NULL` from `invitations.invited_by`: **a migration is needed if you use invitations** (`ALTER TABLE "invitations" ALTER COLUMN "invited_by" DROP NOT NULL`, see the migrations guide, "To 0.19"). `@softistx/janus-graphql` makes `JanusInvitation.invitedBy` nullable (`ID`, was `ID!`); the `issueInvitation` mutation still records the signed-in user. `@softistx/janus-mail`: `mail.invitation(to, { inviter?, … })` takes no `inviter` for such an invitation, and the e-mail names no one: « Vous êtes invité à rejoindre {organization} » / "You are invited to join {organization}", in the subject, the HTML and the text; templates of your own are given `inviter` only when there is one. Fixes [#563](https://github.com/softistx/nxgt-janus/issues/563).

### Patch Changes

- Updated dependencies [[`37df454`](https://github.com/softistx/nxgt-janus/commit/37df454839b3ffb2c35a26e32189720ade4be775), [`2bf2fcb`](https://github.com/softistx/nxgt-janus/commit/2bf2fcbd557caab29ccc716b0efc295e7901a915), [`8e176af`](https://github.com/softistx/nxgt-janus/commit/8e176af2be6e5899efeaff59ba049c81187af9d8), [`6b2b94c`](https://github.com/softistx/nxgt-janus/commit/6b2b94cc4192b875aac437233d5bba05c2eb066e)]:
  - @softistx/janus@0.47.0

## 0.20.0

### Minor Changes

- [#570](https://github.com/softistx/nxgt-janus/pull/570) [`fd9bd79`](https://github.com/softistx/nxgt-janus/commit/fd9bd79b0ae1e640d5141bc57e46d57faaea995d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Invitations carry an opaque `ref` to the application's own record, and can be filtered, ordered and counted. `invitations.issue` takes `ref` (1 to 100 characters, kept as given, answered as `invitation.ref`, `null` when none); `invitations.list(scope, { status?, role?, ref?, order?: 'asc' | 'desc', limit?, after? })` filters on role and ref and pages newest first with `order: 'desc'`; `invitations.count(scope, { status?, role?, ref? })` answers how many match. The `InvitationStore` port gains optional, additive pieces: `InvitationRecord.ref`, `role`, `ref` and `order` on the page request, and an optional `countScopeInvitations` (the core pages through `listScopeInvitations` without it). `createMemoryInvitations` and the conformance suite cover them. `@softistx/janus-mongo` stores `ref` and adds the `scopeRef` index (`syncMongoInvitations` creates it; documents stored before read as `ref: null`). `@softistx/janus-drizzle` adds a nullable `invitations.ref` column and an `invitations_scope_ref_id` index: **a migration is needed if you use invitations** (see the migrations guide, "To 0.18"). **Upgrading `@softistx/janus-mongo`: run `syncMongoInvitations` (or `syncAll`) before deploying** — the stored validator is strict (`additionalProperties: false`) and refuses every invitation insert, `ref` or not, until it runs. **A custom `InvitationStore` must honour `role`, `ref` and `order` in `listScopeInvitations` and `countScopeInvitations`** (when it implements the latter); the conformance cases `invitations.list-filters` and `invitations.count` check it. Fixes [#560](https://github.com/softistx/nxgt-janus/issues/560).

### Patch Changes

- Updated dependencies [[`fd9bd79`](https://github.com/softistx/nxgt-janus/commit/fd9bd79b0ae1e640d5141bc57e46d57faaea995d)]:
  - @softistx/janus@0.46.0

## 0.19.0

### Minor Changes

- [#581](https://github.com/softistx/nxgt-janus/pull/581) [`c035796`](https://github.com/softistx/nxgt-janus/commit/c03579601b891a28bf43e740e84148af0f1358bb) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `createMongoInvitations(db, { collection })` and `syncMongoInvitations(db, { collection, ...syncOptions })` take the name of the invitations collection, for an application that already has an `invitations` collection of its own. Pass the same name to both. The default stays `'invitations'`, and an empty or non-string name is a `TypeError`.

- [#584](https://github.com/softistx/nxgt-janus/pull/584) [`3bb5eef`](https://github.com/softistx/nxgt-janus/commit/3bb5eef0b518deda31a9c1312b340b4ab5c4763c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `syncMongoInvitations(db, { expiry: { graceDays, keepAccepted } })` configures the `expiry` TTL index: `graceDays` (an integer of 0 or more, default 30) is how long a lapsed invitation stays, and `keepAccepted: true` (default `false`) keeps accepted invitations for good, as a history. A wrong shape is a `TypeError` before any I/O. A changed `expiry` on a live collection makes the sync drop and recreate the index. Defaults are unchanged.

### Patch Changes

- Updated dependencies [[`61fea02`](https://github.com/softistx/nxgt-janus/commit/61fea02ea3be04ac9c163ff5d11a27b1f95fb629), [`97b157d`](https://github.com/softistx/nxgt-janus/commit/97b157d6f6971da03bfb65c4b80bc9668f7eec51)]:
  - @softistx/janus@0.45.0

## 0.18.1

### Patch Changes

- Updated dependencies [[`fd7e81e`](https://github.com/softistx/nxgt-janus/commit/fd7e81e365752293e303f72db0501c0d56b3a9a6), [`c4a0c2d`](https://github.com/softistx/nxgt-janus/commit/c4a0c2dd3182a0e703ec8b191eb9f682b3b1f7af)]:
  - @softistx/janus@0.44.0

## 0.18.0

### Minor Changes

- [#486](https://github.com/softistx/nxgt-janus/pull/486) [`7c77146`](https://github.com/softistx/nxgt-janus/commit/7c7714687226257d9d455a34254c4fd6c994986f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `createMongoInvitations(db)` and `syncMongoInvitations(db)`: the MongoDB `InvitationStore` of `@softistx/janus`' opt-in invitations port, with the `invitations` collection definition. Its indexes: a unique `codeHash`, a partial unique index on `{ scope, email }` for `status: 'pending'` (one pending invitation per scope and address), the listing index, and a TTL index that drops an invitation 30 days after `expiresAt`. A separate, opt-in sync step, like `syncMongoApiKeys`; `deleteExpiredInvitations` is not implemented.
  
  Needs the `@softistx/janus` minor that adds the invitations port (0.43.0) released with or before it; the peer floor rises to 0.43.0.

### Patch Changes

- Updated dependencies [[`029d3d4`](https://github.com/softistx/nxgt-janus/commit/029d3d4848a603f43afedc3321c25557dcdecd04), [`226ea08`](https://github.com/softistx/nxgt-janus/commit/226ea08337a823386492a6f7d9f3fab209d6176d), [`a6ab575`](https://github.com/softistx/nxgt-janus/commit/a6ab5752b373b1f2b300b0142f5161ceaa1fadd6)]:
  - @softistx/janus@0.43.0

## 0.17.0

### Minor Changes

- [#433](https://github.com/softistx/nxgt-janus/pull/433) [`56a9ec7`](https://github.com/softistx/nxgt-janus/commit/56a9ec7ccf493a0ca95759463d4a826a94f0f69f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add the passkey store to the MongoDB and PostgreSQL adapters. `janus-mongo` gains a `passkeys` collection (unique `credentialId`, `userId` index) wired into `createMongoStores`, and `passkeyRegistration` joins the token kinds; run `syncMongoAdapter(db)` before deploying. `janus-drizzle` gains an opt-in `passkeys` table (`defineJanusTables().passkeys`, wired when `options.tables.passkeys` is passed) and `passkeyRegistration` joins the `tokens_kind` check: the migration is in `docs/guide/migrations.md`. `janus-kit` wires the slot over both.

### Patch Changes

- Updated dependencies [[`519f5a7`](https://github.com/softistx/nxgt-janus/commit/519f5a74d99604830a7b7b5a8c5f596f50ee3946), [`79654ce`](https://github.com/softistx/nxgt-janus/commit/79654ce888d6ce6974d078055c69b476550d1753), [`a1d3caf`](https://github.com/softistx/nxgt-janus/commit/a1d3caf90f182772792e0a0450739beaf68db5d0), [`f61b81a`](https://github.com/softistx/nxgt-janus/commit/f61b81aa10d32c0a5667b75757249338a2a68183)]:
  - @softistx/janus@0.42.0

## 0.16.3

### Patch Changes

- Updated dependencies [[`2c7cd4b`](https://github.com/softistx/nxgt-janus/commit/2c7cd4bda7b6450788edfe63b40adc22992eeaf9)]:
  - @softistx/janus@0.41.0

## 0.16.2

### Patch Changes

- Updated dependencies [[`4ad42ff`](https://github.com/softistx/nxgt-janus/commit/4ad42ffdc21b84b0a27254eef8d3e07ce0ef3233)]:
  - @softistx/janus@0.40.0

## 0.16.1

### Patch Changes

- Updated dependencies [[`a123440`](https://github.com/softistx/nxgt-janus/commit/a123440b05f742b3ac56dbc20c07a8f62cef8a1f)]:
  - @softistx/janus@0.39.0

## 0.16.0

### Minor Changes

- [#384](https://github.com/softistx/nxgt-janus/pull/384) [`90b007e`](https://github.com/softistx/nxgt-janus/commit/90b007eb34d3703ec0caf1312857bb72cabd5e2f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - BREAKING: depends on `@softistx/mongo` from GitHub Packages in place of the `@nxgt/*` packages of the same names. Install the `@softistx/*` package(s) and drop the `@nxgt/*` one(s), then change your imports; the peer floor is raised to the `@softistx` release listed in `peerDependencies`.

### Patch Changes

- Updated dependencies [[`bc217b5`](https://github.com/softistx/nxgt-janus/commit/bc217b58b10f10df63a2a757ae2ceddbb2f4d1fd)]:
  - @softistx/janus@0.38.1

## 0.15.0

### Minor Changes

- [#370](https://github.com/softistx/nxgt-janus/pull/370) [`8c059c3`](https://github.com/softistx/nxgt-janus/commit/8c059c314da23455a8fbed9d2c6cd05ad61be22d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add the `socialLinks` collection (unique `providerAccount` index on `{ provider, accountId }`) and the `socialFlow` token kind, for `@softistx/janus`' optional `socialLinks` slot. `createMongoStores` wires the slot and `janusCollections` gains the definition. **Run `syncMongoAdapter(db)` before deploying**: the previous validator refuses a `socialFlow` token.

### Patch Changes

- Updated dependencies [[`e6431dc`](https://github.com/softistx/nxgt-janus/commit/e6431dc3ac7a161db229badedefb984047fb3944), [`30d0805`](https://github.com/softistx/nxgt-janus/commit/30d080504ba4248849ec5c1e0096625db7a04459)]:
  - @softistx/janus@0.38.0

## 0.14.0

### Minor Changes

- [#367](https://github.com/softistx/nxgt-janus/pull/367) [`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Renamed from its @nxgt/ name; published to GitHub Packages (private).

### Patch Changes

- Updated dependencies [[`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c)]:
  - @softistx/janus@0.37.0

## 0.13.0

### Minor Changes

- [#305](https://github.com/softistx/nxgt-janus/pull/305) [`571f3d4`](https://github.com/softistx/nxgt-janus/commit/571f3d444b91257e5537688fcb0320272dc1baa5) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add the API key store for `@nxgt/janus`' opt-in `ApiKeyStore` port: `createMongoApiKeys(db)`, `syncMongoApiKeys(db)` and the `apiKeys` collection definition. `touchApiKey` is one conditional update, `revokeApiKey` keeps the first `revokedAt`, and a user's keys are listed in `_id` order from a `{ userId, _id }` index. A TTL index on `expiresAt` drops lapsed keys 30 days after they expire (storage hygiene, not the expiry); `deleteExpiredApiKeys` is not implemented. `syncMongoAdapter` and `createMongoAdapter` are unchanged: run `syncMongoApiKeys` as its own step, or `syncAll`, which now also creates `apiKeys`. Run the sync before deploying a version that configures `janus({ apiKeys })`.

### Patch Changes

- [#310](https://github.com/softistx/nxgt-janus/pull/310) [`1eea0ed`](https://github.com/softistx/nxgt-janus/commit/1eea0edf2f8234de7953db37c3f83a97ce101671) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the API keys guide, errors and troubleshooting say what ends a key (first proofs, resets) and how `create` refuses; the API keys guide gains a vocabulary entry, the `authenticate` overload
  trap and the roadmap line; `@nxgt/janus-mongo` documents `apiKeys` in its
  duplicate-key entry, the unsynced `apiKeys` collection and the five
  collections `syncAll` creates.
- Updated dependencies [[`f66234a`](https://github.com/softistx/nxgt-janus/commit/f66234a6d91a61d5fc08150d9b2fa24bc210885a), [`435a5ba`](https://github.com/softistx/nxgt-janus/commit/435a5ba6e076ccd9889f8480b67d40a192860b30), [`dc9854b`](https://github.com/softistx/nxgt-janus/commit/dc9854b70d3eb8277ccae5f7888261e521619bb5), [`1eea0ed`](https://github.com/softistx/nxgt-janus/commit/1eea0edf2f8234de7953db37c3f83a97ce101671)]:
  - @nxgt/janus@0.36.0

## 0.12.0

### Minor Changes

- [#294](https://github.com/softistx/nxgt-janus/pull/294) [`c4f25d3`](https://github.com/softistx/nxgt-janus/commit/c4f25d32bbf0687d948682d5d30dcbb4f22a1221) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `signOutEverywhere(user, { except, issuedBefore })` takes an `issuedBefore: Date` that ends only the sessions created strictly before it, so a late retry after a credential change spares the sessions opened since. The `SessionStore.revokeUserSessions` port takes it as an optional fourth argument (`issuedBefore?: Date`); the memory, Mongo, Drizzle and Redis stores implement it and the conformance suite checks it. A custom store that ignores the argument would end every session: add the `createdAt < issuedBefore` condition.

### Patch Changes

- Updated dependencies [[`c4f25d3`](https://github.com/softistx/nxgt-janus/commit/c4f25d32bbf0687d948682d5d30dcbb4f22a1221)]:
  - @nxgt/janus@0.35.0

## 0.11.4

### Patch Changes

- Updated dependencies [[`9981a1a`](https://github.com/softistx/nxgt-janus/commit/9981a1a52af54eb5ac9e09d88367bccba7a7e118)]:
  - @nxgt/janus@0.34.0

## 0.11.3

### Patch Changes

- Updated dependencies [[`082162c`](https://github.com/softistx/nxgt-janus/commit/082162c2446a5930db18696b5c9e5183a3749846)]:
  - @nxgt/janus@0.33.0

## 0.11.2

### Patch Changes

- Updated dependencies [[`37f7928`](https://github.com/softistx/nxgt-janus/commit/37f79283a83abdd483e2e8b23e6211d1c3a17d6b)]:
  - @nxgt/janus@0.32.0

## 0.11.1

### Patch Changes

- Updated dependencies [[`4399268`](https://github.com/softistx/nxgt-janus/commit/43992681462f21aa54f26016e68dd955cbefe06e)]:
  - @nxgt/janus@0.31.0

## 0.11.0

### Minor Changes

- [#270](https://github.com/softistx/nxgt-janus/pull/270) [`689e0ce`](https://github.com/softistx/nxgt-janus/commit/689e0ce3ab57d3dfc3a9e0f08dd6aad8ebdf44f6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `access.holders(object, relation, { first, after, search, matches })` lists the single entities holding a relation on an object, by cursor pages ordered by type then id, optionally filtered by a text their id contains or by a predicate (for the holder's email or name, read from the user store). The `RelationStore` port gains an optional `findHolders(request)`, so a store without it keeps working: the core pages `findEntities` in memory. `createMongoRelations` and `createDrizzleRelations` implement it in the database, the reference store implements it, and the relation conformance suite checks it when present. `HolderPageRequest`, `holderCursor`, `readHolderCursor`, `pageOfHolders` and `idMatches` are exported from `@nxgt/janus/permissions` for adapter authors.

### Patch Changes

- Updated dependencies [[`689e0ce`](https://github.com/softistx/nxgt-janus/commit/689e0ce3ab57d3dfc3a9e0f08dd6aad8ebdf44f6)]:
  - @nxgt/janus@0.30.0

## 0.10.0

### Minor Changes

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

### Patch Changes

- Updated dependencies [[`a88acf0`](https://github.com/softistx/nxgt-janus/commit/a88acf0f4e364f413a2b3ad0ae1d11494ffb0241), [`a953d84`](https://github.com/softistx/nxgt-janus/commit/a953d845ff61140be80af7fd3eb805876f1e1b38)]:
  - @nxgt/janus@0.29.0

## 0.9.5

### Patch Changes

- Updated dependencies [[`ba8ac81`](https://github.com/softistx/nxgt-janus/commit/ba8ac81c6f8149b0063541172c994ed5e5990b91)]:
  - @nxgt/janus@0.28.0

## 0.9.4

### Patch Changes

- Updated dependencies [[`9783db4`](https://github.com/softistx/nxgt-janus/commit/9783db4f9f68585f45821ce7013aa65d4c4ab5dc)]:
  - @nxgt/janus@0.27.0

## 0.9.3

### Patch Changes

- Updated dependencies [[`1795b95`](https://github.com/softistx/nxgt-janus/commit/1795b952cc3070c72034ca8aedb7457c45888fde)]:
  - @nxgt/janus@0.26.0

## 0.9.2

### Patch Changes

- [#235](https://github.com/softistx/nxgt-janus/pull/235) [`35014b0`](https://github.com/softistx/nxgt-janus/commit/35014b0d2bd7076a887ae41da52396a5eed241af) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Documentation only: the TTL indexes drop lapsed tokens as well as sessions, so `deleteExpiredTokens` is deliberately not implemented either, and `auth.collectExpired()` still answers `UNSUPPORTED` with this adapter. The `createMongoStores` JSDoc named `sessions.collectExpired()`, which does not exist.
- Updated dependencies [[`edabeb3`](https://github.com/softistx/nxgt-janus/commit/edabeb310e1e944c0f555979d5f119302f35618b)]:
  - @nxgt/janus@0.25.0

## 0.9.1

### Patch Changes

- Updated dependencies [[`7e3bfc8`](https://github.com/softistx/nxgt-janus/commit/7e3bfc837dc8586a41f7630dc98fd48ee199622f), [`04f378c`](https://github.com/softistx/nxgt-janus/commit/04f378c37a55d6b6c9609aab4394e749c6950be2), [`311c80d`](https://github.com/softistx/nxgt-janus/commit/311c80db5875e9e878dfff946b71deac6bf58b16)]:
  - @nxgt/janus@0.24.0

## 0.9.0

### Minor Changes

- [#218](https://github.com/softistx/nxgt-janus/pull/218) [`edbd4f3`](https://github.com/softistx/nxgt-janus/commit/edbd4f3b5a2faed9e2ee8a59ead8910b4b9031ff) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The `kind` enum of the `tokens` validator admits `changeEmail`, the token kind of `@nxgt/janus`'s change of e-mail. **A sync is required**: run `syncMongoAdapter(db)` before deploying. Until it has run, the first write of a `changeEmail` token fails with `STORE_FAILED`, caused by `Document failed validation`; no document is rewritten.

### Patch Changes

- Updated dependencies [[`349664c`](https://github.com/softistx/nxgt-janus/commit/349664c16b994a4957ad2e37580b67fd0f2cb22d), [`edbd4f3`](https://github.com/softistx/nxgt-janus/commit/edbd4f3b5a2faed9e2ee8a59ead8910b4b9031ff)]:
  - @nxgt/janus@0.23.0

## 0.8.4

### Patch Changes

- [#211](https://github.com/softistx/nxgt-janus/pull/211) [`01867bc`](https://github.com/softistx/nxgt-janus/commit/01867bc438ec82cdcf867ab755a2af72874346bc) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept TypeScript 7 as well as 6: the `typescript` peer is `^6.0.3 || ^7.0.0`. The packages use TypeScript for its type-level API only, and the type tests, including every compile-time refusal, pass under 7.0.2.
- Updated dependencies [[`01867bc`](https://github.com/softistx/nxgt-janus/commit/01867bc438ec82cdcf867ab755a2af72874346bc)]:
  - @nxgt/janus@0.22.1

## 0.8.3

### Patch Changes

- Updated dependencies [[`8d9256d`](https://github.com/softistx/nxgt-janus/commit/8d9256dc52bf0c4dd5d489cad37c469cdd7ba812)]:
  - @nxgt/janus@0.22.0

## 0.8.2

### Patch Changes

- Updated dependencies [[`d450195`](https://github.com/softistx/nxgt-janus/commit/d450195141da06ffb138dd74159ee2865bdd7369)]:
  - @nxgt/janus@0.21.0

## 0.8.1

### Patch Changes

- Updated dependencies [[`e064597`](https://github.com/softistx/nxgt-janus/commit/e0645973a37b64ddd47aa4540fd195172888f9b6), [`9629708`](https://github.com/softistx/nxgt-janus/commit/962970815238b4e6684256c9e891b2e662d76b68)]:
  - @nxgt/janus@0.20.0

## 0.8.0

### Minor Changes

- [#202](https://github.com/softistx/nxgt-janus/pull/202) [`3a4ecaa`](https://github.com/softistx/nxgt-janus/commit/3a4ecaada09a5063c9c803bab383f9c8d2fcb5e3) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **`findMany(ids)` on every user type: several users by id, in one query.** `auth.staff.findMany(ids: readonly string[]): Promise<User[]>` answers the users of that type **in the order the ids were given**, each once — a repeated id at its first place. An id `find` answers `null` for — malformed, unknown, or held by a user of another type — is **left out**, never an error, so the answer may be shorter than `ids`: match by `user.id`, never by position. An empty list answers `[]` without reaching the store; any length is read, 100 ids per query, one query after another. A failure is `STORE_FAILED`, never a shorter list; something other than an array is a bare `TypeError`. For a list of rows, where one `find` per row would fill the connection pool.
  
  `@nxgt/janus`: **the users store gains an optional method, `findUsers(ids)`**, the second optional capability after `sessions.deleteExpiredSessions`. It answers the users holding the ids, whatever their type, in any order, and leaves out an id nobody holds; the core calls it with 1 to 100 distinct, well-formed ids. **A store without it keeps working**: `findMany` reads with `findUser` instead, ten at a time. `StoreCapabilities` gains `findUsers`, and `janus()` refuses a `findUsers` that is present but not a function. The reference store implements it. `@nxgt/janus/conformance` gains `users.findUsers`, `users.findUsersNone` and `outage.findUsers`, skipped with their reason for a store that lacks the method; a case's `needs` may now name several things (`['faults', 'findUsers']`), and the new `CaseNeed` type names what it may hold. An adapter that reads `ConformanceCase.needs` as a single string should read it as one or a list. Three new compile-time refusals (155 in all).
  
  `@nxgt/janus-drizzle` and `@nxgt/janus-mongo` implement `users.findUsers` in one statement — `inArray` on the users' id, and `$in` on `_id`. `@nxgt/janus-webhooks`: its copy of the conformance suite's `describeSuite` reads a case needing several things, as `@nxgt/janus`'s does; no change to its suite.

### Patch Changes

- Updated dependencies [[`3a4ecaa`](https://github.com/softistx/nxgt-janus/commit/3a4ecaada09a5063c9c803bab383f9c8d2fcb5e3)]:
  - @nxgt/janus@0.19.0

## 0.7.3

### Patch Changes

- Updated dependencies [[`62a838f`](https://github.com/softistx/nxgt-janus/commit/62a838fe2bbb25743c556c80e7c3bd4bc8a49232), [`9fd9e98`](https://github.com/softistx/nxgt-janus/commit/9fd9e987226994c551ae49b27277f52eba605f03)]:
  - @nxgt/janus@0.18.0

## 0.7.2

### Patch Changes

- Updated dependencies [[`c0a91ca`](https://github.com/softistx/nxgt-janus/commit/c0a91ca63f7baf8285bc6a73f8cad50410531070)]:
  - @nxgt/janus@0.17.0

## 0.7.1

### Patch Changes

- Updated dependencies [[`530e301`](https://github.com/softistx/nxgt-janus/commit/530e301eaf523af0b4f1d637e1990564bde70489), [`fba19d4`](https://github.com/softistx/nxgt-janus/commit/fba19d47836fb4dfbe11df7e5a184284082ac061), [`819c954`](https://github.com/softistx/nxgt-janus/commit/819c95494bdefe372284ef25a630c3f601d7765a)]:
  - @nxgt/janus@0.16.0

## 0.7.0

### Minor Changes

- [#170](https://github.com/softistx/nxgt-janus/pull/170) [`3468e6b`](https://github.com/softistx/nxgt-janus/commit/3468e6b1e010e2e50cb0e2e0cf299f469aadf906) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Admits the token kind `magicLink`, `@nxgt/janus` 0.15's sign-in link.
  
  **Run `syncMongoAdapter(db)` or `syncMongoStores(db)` before deploying.** The `kind` enum the previous sync wrote refuses `magicLink`, so `magicLink.request` fails with `STORE_FAILED` (`Document failed validation`) until it runs. No document is rewritten.

### Patch Changes

- Updated dependencies [[`c69356d`](https://github.com/softistx/nxgt-janus/commit/c69356da514446558f728ac45981aaecef88be1d), [`3468e6b`](https://github.com/softistx/nxgt-janus/commit/3468e6b1e010e2e50cb0e2e0cf299f469aadf906)]:
  - @nxgt/janus@0.15.0

## 0.6.2

### Patch Changes

- Updated dependencies [[`f171ae3`](https://github.com/softistx/nxgt-janus/commit/f171ae3abed8780e9cf61999daf48a3d2cd192ef), [`b3c2487`](https://github.com/softistx/nxgt-janus/commit/b3c248732df07bac2d5ca4e8d218092b491b7b10)]:
  - @nxgt/janus@0.14.0

## 0.6.1

### Patch Changes

- Updated dependencies [[`fac44ba`](https://github.com/softistx/nxgt-janus/commit/fac44baa935d90c451d05b942c8158606da2f1b2)]:
  - @nxgt/janus@0.13.0

## 0.6.0

### Minor Changes

- [#157](https://github.com/softistx/nxgt-janus/pull/157) [`1c7d59e`](https://github.com/softistx/nxgt-janus/commit/1c7d59eb7e74ee6e10c662af90fbd097a4132199) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Implements `SessionStore.reauthenticateSession` — one `findOneAndUpdate` filtered on `revokedAt: null` — and admits the token kind `stepUp`.
  
  **Run `syncMongoAdapter(db)` or `syncMongoStores(db)` before deploying.** The `kind` enum the previous sync wrote refuses `stepUp`, so a step-up request fails with `STORE_FAILED` (`Document failed validation`) until it runs. No document is rewritten.

### Patch Changes

- Updated dependencies [[`87852d5`](https://github.com/softistx/nxgt-janus/commit/87852d5652adcc9a980d9a5f700d27defadffcd7), [`1c7d59e`](https://github.com/softistx/nxgt-janus/commit/1c7d59eb7e74ee6e10c662af90fbd097a4132199)]:
  - @nxgt/janus@0.12.0

## 0.5.1

### Patch Changes

- Updated dependencies [[`9e4bbf5`](https://github.com/softistx/nxgt-janus/commit/9e4bbf53891d98be7291f2e7589a5451903bfa73)]:
  - @nxgt/janus@0.11.0

## 0.5.0

### Minor Changes

- [#143](https://github.com/softistx/nxgt-janus/pull/143) [`d759f80`](https://github.com/softistx/nxgt-janus/commit/d759f802a0288ff66b53b62617b3f3233f509e8c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Recovery codes on a second factor, for `@nxgt/janus` 0.10. A user's `secondFactor` keeps `recoveryCodes`, the codes' keyed hashes, in order. The field is optional in the collection's schema, and a factor written before it existed reads as having none, `[]`: no document is rewritten.
  
  **Run the sync before deploying.** The validator the previous `syncMongoStores(db)` wrote refuses the new field: until the sync has run, every write of a second factor — `enroll`, `activate`, a confirmed code — fails with `STORE_FAILED`, caused by `Document failed validation`. The new validator still accepts what the previous version writes.
  
  **Finish the rollout before users hold codes.** An instance still on 0.4 reads a factor without its `recoveryCodes`, and writes it back whole when it accepts a code: a user who signs in there loses the recovery codes an instance of 0.5 gave them. Run the two side by side only while no user has been given codes, which `@nxgt/janus` does from `secondFactor.activate` on.

### Patch Changes

- Updated dependencies [[`af8bf10`](https://github.com/softistx/nxgt-janus/commit/af8bf104d671f17a843d672ae86ae9ddad2559fb), [`7a419b9`](https://github.com/softistx/nxgt-janus/commit/7a419b9989de593b354dbf1ffdf6791202be6c0b), [`0789c39`](https://github.com/softistx/nxgt-janus/commit/0789c39bcc86f0b14738032020254b2d9465da0f), [`c9bcfe0`](https://github.com/softistx/nxgt-janus/commit/c9bcfe0ff6eff1347f6116a773be2df9d3893fa6)]:
  - @nxgt/janus@0.10.0

## 0.4.4

### Patch Changes

- Updated dependencies [[`0be654f`](https://github.com/softistx/nxgt-janus/commit/0be654f2fb2d02186cf68cab070d59b8b039d129)]:
  - @nxgt/janus@0.9.0

## 0.4.3

### Patch Changes

- [#92](https://github.com/softistx/nxgt-janus/pull/92) [`a72fbc3`](https://github.com/softistx/nxgt-janus/commit/a72fbc30ae56ea0b178b22a62572bb9fbc2bdcb9) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The README states each peer range exactly as the manifest declares it: `@nxgt/mongo` `>=0.17.0 <1` in `@nxgt/janus-mongo`, and in `@nxgt/janus-kit` the `@nxgt/telemetry` `>=0.2.1 <1` that `telemetry: true` needs through `@nxgt/janus-telemetry`.

## 0.4.2

### Patch Changes

- [#88](https://github.com/softistx/nxgt-janus/pull/88) [`f110240`](https://github.com/softistx/nxgt-janus/commit/f110240ee02a4ce3b34b1313c172d3de5d3b5bb9) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the README gains "Type safety, counted": eleven plausible mistakes the compiler refuses — a connection string, `@nxgt/mongo`'s connection, its promise not awaited or the driver's client instead of a database, a sync option in the wrong case, and the adapter or one of its stores passed where another is expected — each measured by a `@ts-expect-error` case in `test/types/adapter.ts`. The README also names `typescript` in its install block, and gains its Licence section.
- Updated dependencies [[`24b2067`](https://github.com/softistx/nxgt-janus/commit/24b20673eea1f96316a216b2b2c973bbd493330e)]:
  - @nxgt/janus@0.8.6

## 0.4.1

### Patch Changes

- Updated dependencies [[`206c2f0`](https://github.com/softistx/nxgt-janus/commit/206c2f0a2c496b964199a9f3cce5fb9d379cb1a2)]:
  - @nxgt/janus@0.8.0

## 0.4.0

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

### Patch Changes

- Updated dependencies [[`9061454`](https://github.com/softistx/nxgt-janus/commit/9061454e31b6a96097bf44467f99e67c32c86c0f)]:
  - @nxgt/janus@0.7.0

## 0.3.2

### Patch Changes

- Updated dependencies [[`6e06d6f`](https://github.com/softistx/nxgt-janus/commit/6e06d6f918044454f1ea8144b1909c1be57e7579)]:
  - @nxgt/janus@0.6.0

## 0.3.1

### Patch Changes

- [#62](https://github.com/softistx/nxgt-janus/pull/62) [`6ecc391`](https://github.com/softistx/nxgt-janus/commit/6ecc391abfddef55fd4426fd96ecabeb3295308d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The second factor's secret is described as it now is: sealed by `@nxgt/janus` with AES-256-GCM before the store sees it. The docs add a query to find secrets still sealed with a key you are rotating out.
- Updated dependencies [[`daa00a1`](https://github.com/softistx/nxgt-janus/commit/daa00a196bd1935d8d53cdb6481367e41e65ee4d)]:
  - @nxgt/janus@0.5.0

## 0.3.0

### Minor Changes

- [#60](https://github.com/softistx/nxgt-janus/pull/60) [`23c5801`](https://github.com/softistx/nxgt-janus/commit/23c5801d801bb927b137da7f88d6abfee853900d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The store port gains what one-time codes need. No flow uses it yet: the second factor and e-mail sign-in codes come next.
  
  - `UserRecord.secondFactor` is a TOTP secret, which the core will seal once the second factor ships, with its confirmation and the last step accepted, or `null`. `UserPatch` names it like `password`.
  - `TokenRecord` gains `codeHash` and `attempts`, and `TokenKind` gains `'secondFactor'` and `'signInCode'`.
  - `TokenStore.countAttempt(tokenHash, kind)` is a new required method. It is one conditional write that counts an attempt at a code and answers the token after it. A spent token is answered as it is, and an unknown one is `null`.
  
  **For an adapter author:** implement `countAttempt`, store the new fields, and run the conformance suite. It has six new cases, including twenty concurrent attempts that must answer twenty distinct counts, and attempts racing a redemption that must never be counted once it spent the token.
  
  **`@nxgt/janus-drizzle`:** `users` gains four `second_factor_*` columns, and `tokens` gains `code_hash` and `attempts`. Run `drizzle-kit generate`, then migrate, before deploying.
  
  **`@nxgt/janus-mongo`:** rewrite no document, but **run `syncMongoAdapter(db)` or `syncMongoStores(db)` before deploying**. The validator the previous sync wrote refuses the new fields, so every sign-up and one-time token fails with `STORE_FAILED` (`Document failed validation`) until it runs. A document written before reads as no second factor, no code and no attempt.
  
  **`@nxgt/janus-redis`** needs no migration: a token written before reads as no code and no attempt.

### Patch Changes

- Updated dependencies [[`23c5801`](https://github.com/softistx/nxgt-janus/commit/23c5801d801bb927b137da7f88d6abfee853900d)]:
  - @nxgt/janus@0.4.0

## 0.2.1

### Patch Changes

- Updated dependencies [[`9c64782`](https://github.com/softistx/nxgt-janus/commit/9c64782611e21e6e62d5cd332b48f982f2cbbc63)]:
  - @nxgt/janus@0.3.0

## 0.2.0

### Minor Changes

- [#49](https://github.com/softistx/nxgt-janus/pull/49) [`579ff03`](https://github.com/softistx/nxgt-janus/commit/579ff03d84809d7f1e1bf8f4c32ce5fe76b0aa9a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The examples and guides write the permission model with `related` and `permits`, the keys of `@nxgt/janus` 0.2. They require `@nxgt/janus` 0.2: a minor release, since on 0.x a patch would drop 0.1 without saying so.

### Patch Changes

- [#45](https://github.com/softistx/nxgt-janus/pull/45) [`67106ed`](https://github.com/softistx/nxgt-janus/commit/67106ed205eaa8725e18b08f928288ff03d867a0) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `LOGIN_TAKEN`: the message no longer quotes the login — `insertUser: the login is taken by another patient` — as a message never carries a value, and an e-mail in a log line is personal data. `error.login` and `error.userType` still name it.
  
  **For adapter authors:** `@nxgt/janus/conformance` now checks that a login conflict's message does not quote the login. An adapter that copied the old wording fails `users` until its message drops the value.
- Updated dependencies [[`db8bcaf`](https://github.com/softistx/nxgt-janus/commit/db8bcafb4284fda9a6609207658e17f80c16a5aa), [`67106ed`](https://github.com/softistx/nxgt-janus/commit/67106ed205eaa8725e18b08f928288ff03d867a0), [`579ff03`](https://github.com/softistx/nxgt-janus/commit/579ff03d84809d7f1e1bf8f4c32ce5fe76b0aa9a), [`506075f`](https://github.com/softistx/nxgt-janus/commit/506075ff9eb11f7bb49bcde5cfd5dfe2ddf11e5d)]:
  - @nxgt/janus@0.2.0

## 0.1.2

### Patch Changes

- [#34](https://github.com/softistx/nxgt-janus/pull/34) [`110e70c`](https://github.com/softistx/nxgt-janus/commit/110e70cfa29020429cd8a59ec51d152ff742e692) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `createMongoAdapter(db)` answers `{ store, relations }`, the keys `janus()` takes them under: `janus({ …, ...createMongoAdapter(db) })` wires the identity stores and the relation store in one spread, so deleting a user deletes their tuples without a second wiring. `syncMongoAdapter(db)` syncs the four collections in one deployment step. `createMongoStores` and `createMongoRelations` stay, for one side alone.
- Updated dependencies [[`fe5bbfd`](https://github.com/softistx/nxgt-janus/commit/fe5bbfd26bad216941d8743541f579ea485d81b1), [`cfe8524`](https://github.com/softistx/nxgt-janus/commit/cfe8524656fecbc21ec52f7f3a2703ed17f92bbb), [`4d9ed5f`](https://github.com/softistx/nxgt-janus/commit/4d9ed5f2045efa4f6b0bd2ef09082f3f885eace1)]:
  - @nxgt/janus@0.1.3

## 0.1.1

### Patch Changes

- [#24](https://github.com/softistx/nxgt-janus/pull/24) [`2f6f326`](https://github.com/softistx/nxgt-janus/commit/2f6f326c458665418e8ed4597c33eab5192be7e6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The README says each side is usable alone: `createMongoStores` for identities,
  `createMongoRelations` for permissions, or both.
- Updated dependencies [[`2f6f326`](https://github.com/softistx/nxgt-janus/commit/2f6f326c458665418e8ed4597c33eab5192be7e6)]:
  - @nxgt/janus@0.1.1

## 0.1.0

### Minor Changes

- [#22](https://github.com/softistx/nxgt-janus/pull/22) [`e14809e`](https://github.com/softistx/nxgt-janus/commit/e14809e2737934c73a21b2dd33dd667bc73df564) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The first public release.

### Patch Changes

- Updated dependencies [[`e14809e`](https://github.com/softistx/nxgt-janus/commit/e14809e2737934c73a21b2dd33dd667bc73df564)]:
  - @nxgt/janus@0.1.0
