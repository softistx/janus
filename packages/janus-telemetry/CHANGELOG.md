# @nxgt/janus-telemetry

## 0.23.12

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

## 0.23.11

### Patch Changes

- Updated dependencies [[`7826cf6`](https://github.com/softistx/janus/commit/7826cf6131936746538ae9ee5356f84627a420b6)]:
  - @softistx/janus@0.102.0

## 0.23.10

### Patch Changes

- Updated dependencies [[`6337a68`](https://github.com/softistx/janus/commit/6337a68c1ef81392be40f30f8d73f2c866ebe275)]:
  - @softistx/janus@0.101.0

## 0.23.9

### Patch Changes

- Updated dependencies [[`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4), [`c21041b`](https://github.com/softistx/janus/commit/c21041b5fd4f89cefd81d4e20ead7445d014658f), [`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4)]:
  - @softistx/janus@0.100.0

## 0.23.8

### Patch Changes

- Updated dependencies [[`d1098c5`](https://github.com/softistx/janus/commit/d1098c5b860144048da22348c8c6418471589cbe)]:
  - @softistx/janus@0.99.0

## 0.23.7

### Patch Changes

- Updated dependencies [[`7ec09fd`](https://github.com/softistx/janus/commit/7ec09fdf2c5185b3bead8cd39e62e6cccb92ab0b)]:
  - @softistx/janus@0.98.0

## 0.23.6

### Patch Changes

- Updated dependencies [[`74f98cf`](https://github.com/softistx/janus/commit/74f98cf79fdb520f63a059da512f4925d441dcbb)]:
  - @softistx/janus@0.97.0

## 0.23.5

### Patch Changes

- Updated dependencies [[`90870e6`](https://github.com/softistx/janus/commit/90870e6d47f9334ce27c5b7c407602d53cb65c07)]:
  - @softistx/janus@0.96.0

## 0.23.4

### Patch Changes

- Updated dependencies [[`29e44f7`](https://github.com/softistx/janus/commit/29e44f71f553cc20abad0dbe3f220f59b444972c)]:
  - @softistx/janus@0.95.0

## 0.23.3

### Patch Changes

- Updated dependencies [[`5fca848`](https://github.com/softistx/janus/commit/5fca848ff32dddf86d5114b60994505676399d0d)]:
  - @softistx/janus@0.94.0

## 0.23.2

### Patch Changes

- Updated dependencies [[`73fd292`](https://github.com/softistx/janus/commit/73fd29213c5ec8366a2be61be78f94ebf54ba590)]:
  - @softistx/janus@0.93.0

## 0.23.1

### Patch Changes

- Updated dependencies [[`398b5a1`](https://github.com/softistx/janus/commit/398b5a1c5091f34be5b6beca8910e500260a9ee6)]:
  - @softistx/janus@0.92.0

## 0.23.0

### Minor Changes

- [#1167](https://github.com/softistx/janus/pull/1167) [`5b47c71`](https://github.com/softistx/janus/commit/5b47c7108c65775256178c22e9d3b08033bb2968) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `signInProven` carries a proof made elsewhere: `amr` (RFC 8176, checked) and `authenticatedAt` (not in the future, not older than the session cap) are recorded on the session, and an `amr` with `mfa` skips the second-factor finish. New `auth.sessions.reauthenticate(user, sessionId, { amr, at })` raises a standing session of the user and merges the `amr`, answering `false` for a session that is not theirs. Unknown options are still a `TypeError`. janus-telemetry marks both as proven (`janus.reauthenticate.proven`, `janus.session.reauthenticated`).

### Patch Changes

- Updated dependencies [[`5b47c71`](https://github.com/softistx/janus/commit/5b47c7108c65775256178c22e9d3b08033bb2968)]:
  - @softistx/janus@0.91.0

## 0.22.7

### Patch Changes

- Updated dependencies [[`b834a9f`](https://github.com/softistx/janus/commit/b834a9f76d7e7dc406b0c363ad18aa9ce0ae481a)]:
  - @softistx/janus@0.90.0

## 0.22.6

### Patch Changes

- [#1132](https://github.com/softistx/janus/pull/1132) [`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Publish on npmjs with public access: no token or scope mapping is needed to install. The published tarballs no longer carry the declaration files of the conformance fixtures.
- Updated dependencies [[`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549)]:
  - @softistx/janus@0.89.3

## 0.22.5

### Patch Changes

- Updated dependencies [[`55e35a3`](https://github.com/softistx/janus/commit/55e35a3acdac04142a0892775adf6fadbe90894e)]:
  - @softistx/janus@0.89.0

## 0.22.4

### Patch Changes

- Updated dependencies [[`3c3a6a8`](https://github.com/softistx/janus/commit/3c3a6a8760f7f46293a28bd19dce4f41201c0b28)]:
  - @softistx/janus@0.88.0

## 0.22.3

### Patch Changes

- Updated dependencies [[`a729972`](https://github.com/softistx/janus/commit/a729972295c2a399ddade144c9ef16da89fbf82b)]:
  - @softistx/janus@0.87.0

## 0.22.2

### Patch Changes

- Updated dependencies [[`314f05c`](https://github.com/softistx/janus/commit/314f05cdddd0365c8469d488bbd0f6767d60a5e8)]:
  - @softistx/janus@0.86.0

## 0.22.1

### Patch Changes

- Updated dependencies [[`850d308`](https://github.com/softistx/janus/commit/850d308eb6c1ca3843321b53b2ee3a2743decd8b)]:
  - @softistx/janus@0.85.0

## 0.22.0

### Minor Changes

- [#1079](https://github.com/softistx/janus/pull/1079) [`6865ebb`](https://github.com/softistx/janus/commit/6865ebb0cbbd7145a25cac65b21016507b2a4f6a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - changePhone.confirm writes janus.phone.changed, never a number, a code or a challenge.

### Patch Changes

- Updated dependencies [[`6865ebb`](https://github.com/softistx/janus/commit/6865ebb0cbbd7145a25cac65b21016507b2a4f6a)]:
  - @softistx/janus@0.84.0

## 0.21.1

### Patch Changes

- [#1072](https://github.com/softistx/janus/pull/1072) [`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Edit and replace a service key without losing its owner's integrations. `apiKeys.updateOwned(current, owner, id, { name?, scopes?, details? })` changes a standing service key, token and expiry kept. `apiKeys.rotateOwned(current, owner, id, { lifetime, grace?, name?, scopes?, details? })` inserts a new key (the overrides apply to it only) and ends the old one: at once for `grace` `0` or absent, otherwise at the earlier of its expiry and now plus `grace`, with the new key's id in the old key's `replacedBy`. A key in grace still counts against `service.maxActive` (the key being rotated excepted, so live tokens stay at most `maxActive` plus one), and a new `service.maxGrace` (default `'7d'`) caps `grace`, a longer one being refused `API_KEY_INVALID` with `field: 'grace'`; a replaced key is not in `expiring`. An edit cannot land on a replaced key: `updateApiKey` answers `null` for one. A new 409 `API_KEY_NOT_STANDING` answers a key that is revoked, lapsed or already replaced, and two concurrent rotations of one key leave one winner. Both calls need the new optional store capability `updateApiKey` (`ApiKeyUpdateMethods`), with `update` conformance cases and `ApiKeyStoreCapabilities.update`; the memory and MongoDB stores have it, and `@softistx/janus-kit`'s `KitApiKeyStore` includes it. `@softistx/janus-drizzle` stores it in a new nullable `replaced_by` column: run `alter table api_keys add column replaced_by text collate "C";` (see its migration guide). `@softistx/janus-hono`, `@softistx/janus-graphql` and `@softistx/janus-telemetry` know the new error code. The `createService`, `updateOwned` and `rotateOwned` messages now name their own call. User keys are not covered yet.
- Updated dependencies [[`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188)]:
  - @softistx/janus@0.83.0

## 0.21.0

### Minor Changes

- [#1064](https://github.com/softistx/janus/pull/1064) [`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Know the codes sent to a phone ([#1063](https://github.com/softistx/janus/issues/1063)). `@softistx/janus-webhooks` signs and verifies the new `user.phoneVerified` event, and `@softistx/janus-webhooks-redis` reads it back from its queue. `@softistx/janus-telemetry` traces `phoneCode.request`, `prepare` and `confirm`: a `janus.phoneCode.sent` event with the user, `janus.signIn.phoneCode` on the sign-in and its refusals, and `janus.mail.throttled` past the per-number limit — never the number, the code or the challenge.
  
  `@softistx/janus-telemetry` counts the new `PHONE_CHANGE_NEEDS_PROOF` among the refusals, never the failures: a span refused with it stays ok.

### Patch Changes

- Updated dependencies [[`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a)]:
  - @softistx/janus@0.82.0

## 0.20.2

### Patch Changes

- Updated dependencies [[`85d4a44`](https://github.com/softistx/janus/commit/85d4a4466a67c3368acced541af9113d0d4fbc8e)]:
  - @softistx/janus@0.81.0

## 0.20.1

### Patch Changes

- Updated dependencies [[`2b0dbe9`](https://github.com/softistx/nxgt-janus/commit/2b0dbe96c81b1f88e74588a84e65c45b3d9577fb)]:
  - @softistx/janus@0.80.0

## 0.20.0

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

### Patch Changes

- Updated dependencies [[`4fb5bcf`](https://github.com/softistx/nxgt-janus/commit/4fb5bcfb214d04e3c19abc7c28b5fb67ca29bf5d)]:
  - @softistx/janus@0.79.0

## 0.19.9

### Patch Changes

- [#971](https://github.com/softistx/nxgt-janus/pull/971) [`d28753d`](https://github.com/softistx/nxgt-janus/commit/d28753ddf3def371d68e660b06e0f88c52f147c3) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Service keys: API keys that belong to an object, outlive their creator and may never expire.
  
  - `@softistx/janus`: `apiKeys.createService(current, { name, owner, scopes, lifetime, details? })`, `listOwned(owner)` and `revokeOwned(owner, id)`, on instances configured with `apiKeys.service: { authorize, maxActive? }`. `'never'` is a `lifetimes` entry that only `createService` takes. A service key has no user (`ApiKeyRecord.userId` and `expiresAt` are nullable, `details` is new) and authenticates to `authenticate(request, { apiKey: true, service: true })` as `via: 'serviceKey'` (`ServiceKeyAuthenticated`); without the option it stays anonymous. New error `API_KEY_REFUSED` (403) when `authorize` says no. The exported conformance specs gain service-key cases; a custom `ApiKeyStore` must keep a null `userId`, a null `expiresAt` and `details`.
  - **Type-level break**: `ApiKey.userId` is now `Id | null` and `expiresAt` is `Date | null` on what `get` and `listBound` answer (a service key has neither), so a consumer that reads them needs a null check. `list`, `create` and `expiring` keep answering `UserApiKey`, with both set.
  - `@softistx/janus-mongo`, `@softistx/janus-drizzle`: store the new shape. **Apply before deploying**: Mongo runs `syncMongoApiKeys(db)` (the old validator refuses a service key; `createService` fails with `STORE_FAILED`); Drizzle applies a migration (`user_id` and `expires_at` nullable, a `details jsonb` column), without which every API-key read and insert fails with `STORE_FAILED`.
  - `@softistx/janus-oauth`: `bearerCaller({ …, serviceKeys: true })` answers a service key as `kind: 'service-key'` with `userId: null`, `scopes`, `bound`, `lastUsedAt` and `details`.
  - `@softistx/janus-graphql`: `useJanus({ apiKey: 'service' })` accepts service keys; `principal()` may answer `via: 'serviceKey'`, and the user guards answer it `FORBIDDEN` (403, `extensions.reason: "serviceKey"`). `boundApiKeys` and `revokeApiKey` treat a service key as not found.
  - `@softistx/janus-telemetry`: knows the `API_KEY_REFUSED` code.
- Updated dependencies [[`d28753d`](https://github.com/softistx/nxgt-janus/commit/d28753ddf3def371d68e660b06e0f88c52f147c3), [`84c83a9`](https://github.com/softistx/nxgt-janus/commit/84c83a9f1c169584b378ec62ba26331911ca0306)]:
  - @softistx/janus@0.78.0

## 0.19.8

### Patch Changes

- Updated dependencies [[`43fea1d`](https://github.com/softistx/nxgt-janus/commit/43fea1d89aee68d530ec6dcfbca467f43111e8aa)]:
  - @softistx/janus@0.77.0

## 0.19.7

### Patch Changes

- Updated dependencies [[`6c8f694`](https://github.com/softistx/nxgt-janus/commit/6c8f694068c68f763329089fb7b35f5a506da395), [`4729f1c`](https://github.com/softistx/nxgt-janus/commit/4729f1c5e7ad4844c10dfd4564cbfbf3fe1d96e7)]:
  - @softistx/janus@0.76.0

## 0.19.6

### Patch Changes

- Updated dependencies [[`49dcac4`](https://github.com/softistx/nxgt-janus/commit/49dcac49cdb8bfb3202f7390faf7e763bc927765), [`894273f`](https://github.com/softistx/nxgt-janus/commit/894273ff1f6883a2e75531146eeb1ed147fee420)]:
  - @softistx/janus@0.75.0

## 0.19.5

### Patch Changes

- Updated dependencies [[`554b1de`](https://github.com/softistx/nxgt-janus/commit/554b1de85689324f39aeb35929ea080fe82016e7)]:
  - @softistx/janus@0.74.0

## 0.19.4

### Patch Changes

- [#935](https://github.com/softistx/nxgt-janus/pull/935) [`d116dec`](https://github.com/softistx/nxgt-janus/commit/d116decfbb9d431e459e008cca9a8cc6add09ae6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - publish to registry.npmjs.org, public; README install section
- Updated dependencies [[`22938c0`](https://github.com/softistx/nxgt-janus/commit/22938c0fdcbe3e90c6f8e8ae5e8efa4d38e970fd)]:
  - @softistx/janus@0.73.1

## 0.19.3

### Patch Changes

- Updated dependencies [[`c08989d`](https://github.com/softistx/nxgt-janus/commit/c08989dc80995a42b037c17f5273c29970370b6a)]:
  - @softistx/janus@0.73.0

## 0.19.2

### Patch Changes

- Updated dependencies [[`484100e`](https://github.com/softistx/nxgt-janus/commit/484100eb5b6fd10fc3b7f3278caf9bdf6bf2072b)]:
  - @softistx/janus@0.72.0

## 0.19.1

### Patch Changes

- Updated dependencies [[`ff9d162`](https://github.com/softistx/nxgt-janus/commit/ff9d162c77b0be6c6703a0ea6d3c156f54692782)]:
  - @softistx/janus@0.71.0

## 0.19.0

### Minor Changes

- [#898](https://github.com/softistx/nxgt-janus/pull/898) [`ad06585`](https://github.com/softistx/nxgt-janus/commit/ad065854fcc729167fa7c4cf93df17ca6d41d17e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `instrumentOAuth(server, options?)` in `@softistx/janus-telemetry`: one span per OAuth endpoint (`oauth.authorize`, `oauth.token`, `oauth.par`, `oauth.introspect`, `oauth.revoke`, `oauth.device`, `oauth.register`, `oauth.deny`, `oauth.denyDevice`) with `oauth.client.id`, `oauth.grant_type`, `oauth.resource`, `oauth.dpop`, `oauth.par` and `oauth.error`, `oauth.client.refused` and `oauth.dpop.refused` warnings, and an `attributes` option for the application's own. A refusal leaves the span `ok`. Never a token, code, secret, e-mail or address. `createOAuthIssuers` in `@softistx/janus-oauth` gains an `instrument(server, resolved)` option that wraps each issuer's server once, when built. [#894](https://github.com/softistx/nxgt-janus/issues/894)

### Patch Changes

- Updated dependencies [[`fc6a247`](https://github.com/softistx/nxgt-janus/commit/fc6a24794c31ad9037ce8996d1eb6e17d7e52218)]:
  - @softistx/janus@0.70.0

## 0.18.10

### Patch Changes

- [#880](https://github.com/softistx/nxgt-janus/pull/880) [`a0a10a3`](https://github.com/softistx/nxgt-janus/commit/a0a10a30779d32a43f1a3cdcf5c1e67c67ba1694) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `traced()` classifies the new `@softistx/janus` code `SOCIAL_STEP_UP_UNMET` (a social flow whose step-up the provider's answer does not prove) as a refusal, not a failure, so the span is not marked as an error. Bump `@softistx/janus` to the release that adds the code.
- Updated dependencies [[`66fcbe0`](https://github.com/softistx/nxgt-janus/commit/66fcbe0600adb3dbb3715a0a17ec89fa657f7936), [`9dbdfd5`](https://github.com/softistx/nxgt-janus/commit/9dbdfd588b80ec5c2d6172284cc6551ec617dfb0)]:
  - @softistx/janus@0.69.0

## 0.18.9

### Patch Changes

- Updated dependencies [[`d521348`](https://github.com/softistx/nxgt-janus/commit/d521348143c93d2dea80dc115adfb640baf5278a)]:
  - @softistx/janus@0.68.0

## 0.18.8

### Patch Changes

- Updated dependencies [[`3cd8a84`](https://github.com/softistx/nxgt-janus/commit/3cd8a8462932b8a4015886bcb54c9289b74bc62e)]:
  - @softistx/janus@0.67.0

## 0.18.7

### Patch Changes

- Updated dependencies [[`32d6288`](https://github.com/softistx/nxgt-janus/commit/32d6288c7538d9716d630f66fb84e63ce8dea046)]:
  - @softistx/janus@0.66.0

## 0.18.6

### Patch Changes

- Updated dependencies [[`8df5702`](https://github.com/softistx/nxgt-janus/commit/8df570286ff6b872b447cd623da576f9e423c409)]:
  - @softistx/janus@0.65.0

## 0.18.5

### Patch Changes

- [#779](https://github.com/softistx/nxgt-janus/pull/779) [`97acd77`](https://github.com/softistx/nxgt-janus/commit/97acd77293a600aee438bc57cc819b265180ea60) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Declarations are now emitted by TypeScript 7.

## 0.18.4

### Patch Changes

- Updated dependencies [[`a7722d0`](https://github.com/softistx/nxgt-janus/commit/a7722d0c785e9f3f8cff4fa6d3549ad3d893f1b8)]:
  - @softistx/janus@0.64.0

## 0.18.3

### Patch Changes

- Updated dependencies [[`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c)]:
  - @softistx/janus@0.63.0

## 0.18.2

### Patch Changes

- Updated dependencies [[`65505b7`](https://github.com/softistx/nxgt-janus/commit/65505b7a1d060365bb970d0114893c2989f71539)]:
  - @softistx/janus@0.62.0

## 0.18.1

### Patch Changes

- [#759](https://github.com/softistx/nxgt-janus/pull/759) [`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Install from npm.softistx.com; published to npm.softistx.com and GitHub Packages.
- Updated dependencies [[`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659)]:
  - @softistx/janus@0.61.1

## 0.18.0

### Minor Changes

- [#752](https://github.com/softistx/nxgt-janus/pull/752) [`9e6f31f`](https://github.com/softistx/nxgt-janus/commit/9e6f31fcec4d43456aaa3b4031b485f1480b89aa) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Traces API keys. The span of `authenticate` that answers a key's principal carries `janus.auth.via: apiKey` and `janus.apiKey.id`; `apiKeys.create` carries the id of the key it made. `janus.apiKey.created` and `janus.apiKey.revoked` are written for `apiKeys.create`, `revoke`, `revokeAll` and `revokeAllBound`, the revoked one with `janus.apiKey.count`. Nothing carries the token, its secret, its hash or its hint.

### Patch Changes

- Updated dependencies [[`bf857ba`](https://github.com/softistx/nxgt-janus/commit/bf857ba7e89d42553d095c16f3c46743e3dd597f)]:
  - @softistx/janus@0.61.0

## 0.17.22

### Patch Changes

- Updated dependencies [[`7b318e2`](https://github.com/softistx/nxgt-janus/commit/7b318e2aa685e147cf2b03fc23b7a5e9ea0077f7), [`6b0e8d1`](https://github.com/softistx/nxgt-janus/commit/6b0e8d1437134794e053b6297f68e344f8c85e62)]:
  - @softistx/janus@0.60.0

## 0.17.21

### Patch Changes

- Updated dependencies [[`6526e13`](https://github.com/softistx/nxgt-janus/commit/6526e135ca4983c0e4eeffba8b3ad61a49bd86f2), [`75c2914`](https://github.com/softistx/nxgt-janus/commit/75c2914b4385713063ccbe46d2281428277205b2), [`0f3f0e5`](https://github.com/softistx/nxgt-janus/commit/0f3f0e5816dc7dfce8d148f0dfaeced5f32b8160)]:
  - @softistx/janus@0.59.0

## 0.17.20

### Patch Changes

- [#700](https://github.com/softistx/nxgt-janus/pull/700) [`3cc1970`](https://github.com/softistx/nxgt-janus/commit/3cc1970c3c02644557b4c905e324d644aa0df61c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `update` now refuses to move the e-mail of a user who holds a second factor (active or waiting) or at least one passkey ([#699](https://github.com/softistx/nxgt-janus/issues/699)). It throws the new `EmailChangeNeedsProofError` (`EMAIL_CHANGE_NEEDS_PROOF`, status 409) and writes nothing: the new address is unproved, and its first proof by code or link would drop the factor and the passkeys. Move such an e-mail with `changeEmail`, which proves the new address and keeps them. An `update` that keeps the e-mail (a change of case included), changes other fields, or targets a user with neither is unchanged. `passkeys.register` also re-reads the e-mail after its insert and withdraws the passkey when it stopped being proved. `janus-hono` and `janus-graphql` answer the code with its 409 through `statusOf`, and `janus-telemetry` records it as a refusal. An exhaustive switch over `JanusErrorCode` must handle `EMAIL_CHANGE_NEEDS_PROOF`.
- Updated dependencies [[`3cc1970`](https://github.com/softistx/nxgt-janus/commit/3cc1970c3c02644557b4c905e324d644aa0df61c)]:
  - @softistx/janus@0.58.0

## 0.17.19

### Patch Changes

- Updated dependencies [[`8422bd9`](https://github.com/softistx/nxgt-janus/commit/8422bd907dc35632bce7486dff8a204ba9296f05), [`c9fb89d`](https://github.com/softistx/nxgt-janus/commit/c9fb89d84a185790f674acc676558d6d1aa2150a)]:
  - @softistx/janus@0.57.0

## 0.17.18

### Patch Changes

- [#686](https://github.com/softistx/nxgt-janus/pull/686) [`75c2628`](https://github.com/softistx/nxgt-janus/commit/75c2628a9a00706f857c2b49ab8f22d9bbd24bcf) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `janus({ magicLink: { enabled: false } })` switches magic-link sign-in off ([#684](https://github.com/softistx/nxgt-janus/issues/684)). `magicLink.request`, `prepare` and `confirm` then throw the new `MagicLinkDisabledError` (`MAGIC_LINK_DISABLED`, status 404) before any store access, so nothing is counted, issued, spent or sent. `auth.magicLink.enabled` exposes the state so a UI can hide the button. The default is `true`: nothing changes for current consumers. `janus-hono` and `janus-graphql` answer the code with its 404 through `statusOf`, and `janus-telemetry` records it as a refusal, not a failure. An exhaustive switch over `JanusErrorCode` must handle `MAGIC_LINK_DISABLED`.
- Updated dependencies [[`75c2628`](https://github.com/softistx/nxgt-janus/commit/75c2628a9a00706f857c2b49ab8f22d9bbd24bcf)]:
  - @softistx/janus@0.56.0

## 0.17.17

### Patch Changes

- Updated dependencies [[`6d88c18`](https://github.com/softistx/nxgt-janus/commit/6d88c18990daf2763cd7bfa48a39c8f7ba25f063)]:
  - @softistx/janus@0.55.0

## 0.17.16

### Patch Changes

- Updated dependencies [[`d0f2604`](https://github.com/softistx/nxgt-janus/commit/d0f2604bb71e947bc0612d65a8ed78217c35b74a), [`ef5450e`](https://github.com/softistx/nxgt-janus/commit/ef5450eb52ffa159540379cdfb152ab3e775f57a)]:
  - @softistx/janus@0.54.0

## 0.17.15

### Patch Changes

- Updated dependencies [[`2e43c66`](https://github.com/softistx/nxgt-janus/commit/2e43c66891cbfe6564183c794ec205168e78281b), [`7332dcf`](https://github.com/softistx/nxgt-janus/commit/7332dcf89946f18a7ba6b8cdbfd6cb18d650b28b)]:
  - @softistx/janus@0.53.0

## 0.17.14

### Patch Changes

- Updated dependencies [[`855ea05`](https://github.com/softistx/nxgt-janus/commit/855ea05e434c2361b21b986c88ab779e6375832d)]:
  - @softistx/janus@0.52.0

## 0.17.13

### Patch Changes

- Updated dependencies [[`43e80ce`](https://github.com/softistx/nxgt-janus/commit/43e80cedb75be2b57ff2b0e22393bf762eeb09eb)]:
  - @softistx/janus@0.51.0

## 0.17.12

### Patch Changes

- Updated dependencies [[`4d06e5e`](https://github.com/softistx/nxgt-janus/commit/4d06e5e12ec15bc59d7e99b4020593f88dd27ffc)]:
  - @softistx/janus@0.50.0

## 0.17.11

### Patch Changes

- Updated dependencies [[`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268)]:
  - @softistx/janus@0.49.0

## 0.17.10

### Patch Changes

- [#605](https://github.com/softistx/nxgt-janus/pull/605) [`9570691`](https://github.com/softistx/nxgt-janus/commit/9570691233cf68b3fb986ae52692b7473f5a4ad7) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `invitations.list`: `nextCursor` now carries a fingerprint of the list it was issued for (scope, status, role, ref and order). Passed back with another filter or order, it is refused with the new `CursorFilterMismatchError` (`CURSOR_FILTER_MISMATCH`, 400) instead of paging through the other list; a cursor that is not one `list` issued stays `INVALID_CURSOR`. The binding is in the core, so every store has it, and stores still receive and return plain ids. `janus-graphql` answers the new error as `BAD_USER_INPUT`; `janus-hono` and `janus-telemetry` know the code. Cursors are opaque: one held from before this release is `INVALID_CURSOR`, so a client restarts its paging after the upgrade.
- Updated dependencies [[`55f2f3f`](https://github.com/softistx/nxgt-janus/commit/55f2f3f2a589cf11b25d6af7275e8cee231ea481), [`9570691`](https://github.com/softistx/nxgt-janus/commit/9570691233cf68b3fb986ae52692b7473f5a4ad7)]:
  - @softistx/janus@0.48.0

## 0.17.9

### Patch Changes

- Updated dependencies [[`37df454`](https://github.com/softistx/nxgt-janus/commit/37df454839b3ffb2c35a26e32189720ade4be775), [`2bf2fcb`](https://github.com/softistx/nxgt-janus/commit/2bf2fcbd557caab29ccc716b0efc295e7901a915), [`8e176af`](https://github.com/softistx/nxgt-janus/commit/8e176af2be6e5899efeaff59ba049c81187af9d8), [`6b2b94c`](https://github.com/softistx/nxgt-janus/commit/6b2b94cc4192b875aac437233d5bba05c2eb066e)]:
  - @softistx/janus@0.47.0

## 0.17.8

### Patch Changes

- Updated dependencies [[`fd9bd79`](https://github.com/softistx/nxgt-janus/commit/fd9bd79b0ae1e640d5141bc57e46d57faaea995d)]:
  - @softistx/janus@0.46.0

## 0.17.7

### Patch Changes

- [#582](https://github.com/softistx/nxgt-janus/pull/582) [`61fea02`](https://github.com/softistx/nxgt-janus/commit/61fea02ea3be04ac9c163ff5d11a27b1f95fb629) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `invitations.beforeAccept`: a hook that runs when a code names a pending invitation, before anything is written, and can refuse by returning `false`. `accept` then throws `INVITATION_REFUSED` (403, `InvitationRefusedError`) and the invitation stays pending.
  
  An exhaustive switch over `JanusErrorCode` must handle the new `INVITATION_REFUSED` code (`@softistx/janus-telemetry` counts it as a refusal; `@softistx/janus-graphql` documents it on `acceptInvitation`).
- Updated dependencies [[`61fea02`](https://github.com/softistx/nxgt-janus/commit/61fea02ea3be04ac9c163ff5d11a27b1f95fb629), [`97b157d`](https://github.com/softistx/nxgt-janus/commit/97b157d6f6971da03bfb65c4b80bc9668f7eec51)]:
  - @softistx/janus@0.45.0

## 0.17.6

### Patch Changes

- Updated dependencies [[`fd7e81e`](https://github.com/softistx/nxgt-janus/commit/fd7e81e365752293e303f72db0501c0d56b3a9a6), [`c4a0c2d`](https://github.com/softistx/nxgt-janus/commit/c4a0c2dd3182a0e703ec8b191eb9f682b3b1f7af)]:
  - @softistx/janus@0.44.0

## 0.17.5

### Patch Changes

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
- Updated dependencies [[`029d3d4`](https://github.com/softistx/nxgt-janus/commit/029d3d4848a603f43afedc3321c25557dcdecd04), [`226ea08`](https://github.com/softistx/nxgt-janus/commit/226ea08337a823386492a6f7d9f3fab209d6176d), [`a6ab575`](https://github.com/softistx/nxgt-janus/commit/a6ab5752b373b1f2b300b0142f5161ceaa1fadd6)]:
  - @softistx/janus@0.43.0

## 0.17.4

### Patch Changes

- [#435](https://github.com/softistx/nxgt-janus/pull/435) [`519f5a7`](https://github.com/softistx/nxgt-janus/commit/519f5a74d99604830a7b7b5a8c5f596f50ee3946) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept the two passkey events, `user.passkeyAdded` and `user.passkeyRemoved`: `webhooks({ types })` and `verifyWebhook` take them (the body carries the user by id, like every event but the social ones), `janus-webhooks-redis` replays them, and `janus-telemetry` classes `PASSKEY_INVALID`, `PASSKEY_TAKEN` and `PASSKEY_LIMIT` as refusals.
- Updated dependencies [[`519f5a7`](https://github.com/softistx/nxgt-janus/commit/519f5a74d99604830a7b7b5a8c5f596f50ee3946), [`79654ce`](https://github.com/softistx/nxgt-janus/commit/79654ce888d6ce6974d078055c69b476550d1753), [`a1d3caf`](https://github.com/softistx/nxgt-janus/commit/a1d3caf90f182772792e0a0450739beaf68db5d0), [`f61b81a`](https://github.com/softistx/nxgt-janus/commit/f61b81aa10d32c0a5667b75757249338a2a68183)]:
  - @softistx/janus@0.42.0

## 0.17.3

### Patch Changes

- Updated dependencies [[`2c7cd4b`](https://github.com/softistx/nxgt-janus/commit/2c7cd4bda7b6450788edfe63b40adc22992eeaf9)]:
  - @softistx/janus@0.41.0

## 0.17.2

### Patch Changes

- Updated dependencies [[`4ad42ff`](https://github.com/softistx/nxgt-janus/commit/4ad42ffdc21b84b0a27254eef8d3e07ce0ef3233)]:
  - @softistx/janus@0.40.0

## 0.17.1

### Patch Changes

- [#392](https://github.com/softistx/nxgt-janus/pull/392) [`a123440`](https://github.com/softistx/nxgt-janus/commit/a123440b05f742b3ac56dbc20c07a8f62cef8a1f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `social.complete` takes an optional `purpose` (`'signIn'` or `'link'`) and refuses a flow of the other kind with the new code `FLOW_PURPOSE_MISMATCH` (`SocialError`, 400, `flowSpent: true`), before the provider is called and before any link or session. `start` and `link` answer the same kind of `flow` string and only `complete` told them apart, so an endpoint meant to finish a link could sign in a sign-in flow. Left out, either kind is accepted as before. A `switch` over `JanusErrorCode` must handle the new member. `janus-hono` treats it as a visitor's refusal (a `?socialError=` redirect), and `janus-telemetry` as a `refusal`. Fixes [#391](https://github.com/softistx/nxgt-janus/issues/391).
- Updated dependencies [[`a123440`](https://github.com/softistx/nxgt-janus/commit/a123440b05f742b3ac56dbc20c07a8f62cef8a1f)]:
  - @softistx/janus@0.39.0

## 0.17.0

### Minor Changes

- [#384](https://github.com/softistx/nxgt-janus/pull/384) [`90b007e`](https://github.com/softistx/nxgt-janus/commit/90b007eb34d3703ec0caf1312857bb72cabd5e2f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - BREAKING: depends on `@softistx/telemetry` from GitHub Packages in place of the `@nxgt/*` packages of the same names. Install the `@softistx/*` package(s) and drop the `@nxgt/*` one(s), then change your imports; the peer floor is raised to the `@softistx` release listed in `peerDependencies`.

### Patch Changes

- Updated dependencies [[`bc217b5`](https://github.com/softistx/nxgt-janus/commit/bc217b58b10f10df63a2a757ae2ceddbb2f4d1fd)]:
  - @softistx/janus@0.38.1

## 0.16.0

### Minor Changes

- [#372](https://github.com/softistx/nxgt-janus/pull/372) [`e6431dc`](https://github.com/softistx/nxgt-janus/commit/e6431dc3ac7a161db229badedefb984047fb3944) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Trace the social flows. `social.start`, `link`, `complete` and `unlink` are spans carrying `janus.social.provider` (the provider's name, never an account id); `social.complete` is counted with the sign-ins; `janus.social.signIn`, `janus.social.linked` and `janus.social.unlinked` are written as events. The new social error codes are classified (`PROVIDER_ERROR` a failure, the others refusals, so a social refusal leaves its span `ok`) and a refusal is logged by code and provider only: never a provider error's `cause`, the `userId` of an inactive user, a `returnTo`, an e-mail, a callback URL, a flow or an authorization URL.

### Patch Changes

- Updated dependencies [[`e6431dc`](https://github.com/softistx/nxgt-janus/commit/e6431dc3ac7a161db229badedefb984047fb3944), [`30d0805`](https://github.com/softistx/nxgt-janus/commit/30d080504ba4248849ec5c1e0096625db7a04459)]:
  - @softistx/janus@0.38.0

## 0.15.0

### Minor Changes

- [#367](https://github.com/softistx/nxgt-janus/pull/367) [`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Renamed from its @nxgt/ name; published to GitHub Packages (private).

### Patch Changes

- Updated dependencies [[`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c)]:
  - @softistx/janus@0.37.0

## 0.14.7

### Patch Changes

- [#306](https://github.com/softistx/nxgt-janus/pull/306) [`dc9854b`](https://github.com/softistx/nxgt-janus/commit/dc9854b70d3eb8277ccae5f7888261e521619bb5) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Classify the new `API_KEY_LIMIT` and `API_KEY_INVALID` error codes as refusals, not failures.
- Updated dependencies [[`f66234a`](https://github.com/softistx/nxgt-janus/commit/f66234a6d91a61d5fc08150d9b2fa24bc210885a), [`435a5ba`](https://github.com/softistx/nxgt-janus/commit/435a5ba6e076ccd9889f8480b67d40a192860b30), [`dc9854b`](https://github.com/softistx/nxgt-janus/commit/dc9854b70d3eb8277ccae5f7888261e521619bb5), [`1eea0ed`](https://github.com/softistx/nxgt-janus/commit/1eea0edf2f8234de7953db37c3f83a97ce101671)]:
  - @nxgt/janus@0.36.0

## 0.14.6

### Patch Changes

- Updated dependencies [[`c4f25d3`](https://github.com/softistx/nxgt-janus/commit/c4f25d32bbf0687d948682d5d30dcbb4f22a1221)]:
  - @nxgt/janus@0.35.0

## 0.14.5

### Patch Changes

- [#291](https://github.com/softistx/nxgt-janus/pull/291) [`9981a1a`](https://github.com/softistx/nxgt-janus/commit/9981a1a52af54eb5ac9e09d88367bccba7a7e118) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Trace `signUp.prepare` and its `send()` like the other prepared requests (`janus.signUp` is written when the account is created), keep `signUp` callable once traced, log `janus.mail.throttled` for `signUp.prepare` and `verifyEmail.prepare`, and classify the new `EMAIL_UNVERIFIED` code as a refusal. Needs `@nxgt/janus` with `EMAIL_UNVERIFIED`.
- Updated dependencies [[`9981a1a`](https://github.com/softistx/nxgt-janus/commit/9981a1a52af54eb5ac9e09d88367bccba7a7e118)]:
  - @nxgt/janus@0.34.0

## 0.14.4

### Patch Changes

- Updated dependencies [[`082162c`](https://github.com/softistx/nxgt-janus/commit/082162c2446a5930db18696b5c9e5183a3749846)]:
  - @nxgt/janus@0.33.0

## 0.14.3

### Patch Changes

- Updated dependencies [[`37f7928`](https://github.com/softistx/nxgt-janus/commit/37f79283a83abdd483e2e8b23e6211d1c3a17d6b)]:
  - @nxgt/janus@0.32.0

## 0.14.2

### Patch Changes

- Updated dependencies [[`4399268`](https://github.com/softistx/nxgt-janus/commit/43992681462f21aa54f26016e68dd955cbefe06e)]:
  - @nxgt/janus@0.31.0

## 0.14.1

### Patch Changes

- Updated dependencies [[`689e0ce`](https://github.com/softistx/nxgt-janus/commit/689e0ce3ab57d3dfc3a9e0f08dd6aad8ebdf44f6)]:
  - @nxgt/janus@0.30.0

## 0.14.0

### Minor Changes

- [#258](https://github.com/softistx/nxgt-janus/pull/258) [`a88acf0`](https://github.com/softistx/nxgt-janus/commit/a88acf0f4e364f413a2b3ad0ae1d11494ffb0241) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Write a user's avatar: `auth.<type>.avatar.set(user, { id }, { ifVersion? })` and `avatar.remove(user, { ifVersion? })` (on the root, `auth.avatar.set`, with several user types, finding the type from the user's record). Janus stores only the id your application chose; upload the image to your own storage first, under a fresh id such as `crypto.randomUUID()`, then call `set`. The user comes back with `user.avatar`.
  
  - `set` refuses an id that is not a non-empty string of at most 512 characters that every store can keep, with the new `AVATAR_ID_INVALID` (400, `AvatarIdInvalidError`), before reading anything. Setting the id the user already has, or removing an absent avatar, writes and sends nothing.
  - Two new user events, `user.avatarChanged` and `user.avatarRemoved`, carry `formerAvatarId`: the id of the image the write let go, which is how your listener deletes it from storage. `UserEventType` gains both, so a `switch` on `event.type` that was exhaustive needs two cases. `formerAvatarId` stays in the process that wrote the event, as `formerEmail` does.
  - `avatar` can no longer name a user type (a compile error, and a `TypeError` for a JavaScript caller).
  - These are server-side methods with no access or freshness check, like `update`: whether a request may change an avatar is the application's to decide.
  
  **`@nxgt/janus-webhooks`** and **`@nxgt/janus-webhooks-redis`** accept the two new event types (`webhooks({ endpoints })` posts them to endpoints whose `types` include them, all of them when `types` is absent, and a queue reads them back). **Upgrade every receiver's `@nxgt/janus-webhooks` before the sender**: an older `verifyWebhook` answers `null` for a type it does not know, and a 0.5.x queue process fails a claim of one with `STORE_FAILED`. Give an endpoint the `types` it knows until then.
  
  **`@nxgt/janus-telemetry`** writes `janus.avatar.set` and `janus.avatar.removed` with the `user.id` and `janus.user.type` (the root form's too), never the avatar id.
  
  **`@nxgt/janus-hono`** only recognises the new `AVATAR_ID_INVALID` code in its tests and docs: it answers 400 `{ code }`.

### Patch Changes

- Updated dependencies [[`a88acf0`](https://github.com/softistx/nxgt-janus/commit/a88acf0f4e364f413a2b3ad0ae1d11494ffb0241), [`a953d84`](https://github.com/softistx/nxgt-janus/commit/a953d845ff61140be80af7fd3eb805876f1e1b38)]:
  - @nxgt/janus@0.29.0

## 0.13.4

### Patch Changes

- Updated dependencies [[`ba8ac81`](https://github.com/softistx/nxgt-janus/commit/ba8ac81c6f8149b0063541172c994ed5e5990b91)]:
  - @nxgt/janus@0.28.0

## 0.13.3

### Patch Changes

- Updated dependencies [[`9783db4`](https://github.com/softistx/nxgt-janus/commit/9783db4f9f68585f45821ce7013aa65d4c4ab5dc)]:
  - @nxgt/janus@0.27.0

## 0.13.2

### Patch Changes

- Updated dependencies [[`1795b95`](https://github.com/softistx/nxgt-janus/commit/1795b952cc3070c72034ca8aedb7457c45888fde)]:
  - @nxgt/janus@0.26.0

## 0.13.1

### Patch Changes

- Updated dependencies [[`edabeb3`](https://github.com/softistx/nxgt-janus/commit/edabeb310e1e944c0f555979d5f119302f35618b)]:
  - @nxgt/janus@0.25.0

## 0.13.0

### Minor Changes

- [#231](https://github.com/softistx/nxgt-janus/pull/231) [`fbe8303`](https://github.com/softistx/nxgt-janus/commit/fbe8303c20d780406e84643e96e9c0845de1ab67) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `instrumentPermissions` traces `replace` like `grant` and `revoke`: a `janus.replace` span carrying the object and `janus.relation`, and one `janus.tuple.granted` audit event per tuple it added and one `janus.tuple.revoked` per tuple it removed, with the attributes `grant` and `revoke` write (a subject set also carries `janus.subject.relation`). Nothing is written when `replace` changes nothing or fails. `PermissionsLike` gains an optional `replace`. Also documents that `janus.<type>.findOrCreate` is traced like `findByEmail`: the span carries the user type and never the key.

### Patch Changes

- Updated dependencies [[`7e3bfc8`](https://github.com/softistx/nxgt-janus/commit/7e3bfc837dc8586a41f7630dc98fd48ee199622f), [`04f378c`](https://github.com/softistx/nxgt-janus/commit/04f378c37a55d6b6c9609aab4394e749c6950be2), [`311c80d`](https://github.com/softistx/nxgt-janus/commit/311c80db5875e9e878dfff946b71deac6bf58b16)]:
  - @nxgt/janus@0.24.0

## 0.12.0

### Minor Changes

- [#220](https://github.com/softistx/nxgt-janus/pull/220) [`9e12709`](https://github.com/softistx/nxgt-janus/commit/9e127095d5e1c59e9030200c120ef82bbffe2186) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `changeEmail.confirm` writes `janus.email.changed`, an info event with `janus.user.type`, the `user.id` of the user who moved to a new address and `janus.email.proved: true` — never the former or the new address, and no `janus.email.verified` besides, since the move is the proof. `update` writes the same event with `janus.email.proved: false` when its patch names the `email` field (the default field name; a renamed one is not seen, an `update` that moved the address and then failed with `STORE_FAILED` is not seen either, and a patch that keeps the same address is still written). `changeEmail.send` is counted by the mail throttle like the other e-mail requests: past its attempts it writes `janus.mail.throttled` with `janus.mail.flow: changeEmail.send` and the `user.id`. Needs the `@nxgt/janus` that ships `changeEmail`.

### Patch Changes

- Updated dependencies [[`349664c`](https://github.com/softistx/nxgt-janus/commit/349664c16b994a4957ad2e37580b67fd0f2cb22d), [`edbd4f3`](https://github.com/softistx/nxgt-janus/commit/edbd4f3b5a2faed9e2ee8a59ead8910b4b9031ff)]:
  - @nxgt/janus@0.23.0

## 0.11.1

### Patch Changes

- [#211](https://github.com/softistx/nxgt-janus/pull/211) [`01867bc`](https://github.com/softistx/nxgt-janus/commit/01867bc438ec82cdcf867ab755a2af72874346bc) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept TypeScript 7 as well as 6: the `typescript` peer is `^6.0.3 || ^7.0.0`. The packages use TypeScript for its type-level API only, and the type tests, including every compile-time refusal, pass under 7.0.2.
- Updated dependencies [[`01867bc`](https://github.com/softistx/nxgt-janus/commit/01867bc438ec82cdcf867ab755a2af72874346bc)]:
  - @nxgt/janus@0.22.1

## 0.11.0

### Minor Changes

- [#209](https://github.com/softistx/nxgt-janus/pull/209) [`8d9256d`](https://github.com/softistx/nxgt-janus/commit/8d9256dc52bf0c4dd5d489cad37c469cdd7ba812) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Proving an e-mail on the application's own proof: `auth.<type>.verifyEmail.proveFirst(user)`.** On a user whose e-mail was never proved, it applies exactly what `magicLink.confirm` and `signInCode.confirm` apply to such an e-mail: in one write it marks the e-mail verified and drops the password and the second factor (active or waiting, with its recovery codes); it revokes every session and spends the reset links and second-factor challenges, before the write and after it; and it sends `user.emailVerified`, then `user.passwordChanged` and `user.secondFactorDisabled` when it dropped them. It answers `{ user, proved: true }`. On an e-mail already proved it does nothing and answers `{ user, proved: false }`. It sends no e-mail, issues no token and counts in neither throttle. An inactive user is `USER_INACTIVE`; a malformed, unknown or other-type id is `NOT_FOUND`, as for `signInProven`; a user written between its read and its write is `VERSION_CONFLICT`; an outage is `STORE_FAILED`. On every type with an e-mail.
  
  `signInProven` proves no e-mail, so an invitation accepted with it alone left a password or a second factor that somebody who signed up with the invited address had set. **Accept an invitation in this order**: `findByEmail` (or `create`), `verifyEmail.proveFirst`, `setPassword` on a type with a password, then `signInProven` — `proveFirst` drops the password and revokes every session, so after `setPassword` it erases the new password, and after `signInProven` it revokes the new session. **Privileged**: call it only after your server verified its own proof of the inbox, on the user that proof names — never with an id a request supplied. `@nxgt/janus`: new type `FirstProof<U>`; three new compile-time refusals (169 in all).
  
  `@nxgt/janus-telemetry`: `verifyEmail.proveFirst` is traced as `janus.<type>.verifyEmail.proveFirst` with the `user.id` it proved, and writes `janus.email.verified` marked `janus.email.proveFirst: true` when it proved — never the address. Needs `@nxgt/janus` 0.22 for the new flow.

### Patch Changes

- Updated dependencies [[`8d9256d`](https://github.com/softistx/nxgt-janus/commit/8d9256dc52bf0c4dd5d489cad37c469cdd7ba812)]:
  - @nxgt/janus@0.22.0

## 0.10.1

### Patch Changes

- [#207](https://github.com/softistx/nxgt-janus/pull/207) [`7eed42d`](https://github.com/softistx/nxgt-janus/commit/7eed42dc4c59501810cfbbd49bf7483ebbbad7e6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The README names `janus.<type>.findByEmail` among the traced reads: its span carries the `user.id` it found, never the address asked for.
- Updated dependencies [[`d450195`](https://github.com/softistx/nxgt-janus/commit/d450195141da06ffb138dd74159ee2865bdd7369)]:
  - @nxgt/janus@0.21.0

## 0.10.0

### Minor Changes

- [#204](https://github.com/softistx/nxgt-janus/pull/204) [`e064597`](https://github.com/softistx/nxgt-janus/commit/e0645973a37b64ddd47aa4540fd195172888f9b6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **E-mail requests in two steps: `prepare`, then `send()`.** `magicLink.prepare(email)`, `signInCode.prepare(email)` and `resetPassword.prepare(email)` validate the input as `request` does, normalise the address and count it against the mail throttle — `MailThrottledError` (`MAIL_THROTTLED`, `retryAfter`) past the limit — and **look nobody up**: the same store calls for any address, none with `mail: { throttle: false }`. `send()` on the answer does the rest of `request` — the lookup, the token issued, the earlier ones spent — and answers what `request` answers, `null` for nobody, **without counting again**. It runs once: a second call, or one after a `send()` that failed, is a `TypeError` (`magicLink.prepare(…).send: already called — a prepared request sends once; call magicLink.prepare again for another`), so each `prepare` permits exactly one issue and nothing a caller passes skips the count. An application that runs `request` in the background, so its time does not tell an account from nobody, can now answer `MAIL_THROTTLED` in the visitor's request and send in the background.
  
  `@nxgt/janus`: `signInCode.prepare` also answers the `challenge`, minted before the lookup, so the visitor's cookie is set whoever holds the address and no decoy is needed; `send()` issues the code under it. New types `PreparedRequest<Issued>` (`{ send() }`, for a link and a reset) and `PreparedCode<U>` (`{ challenge, send() }`). `request(email)` is unchanged; it is now `prepare`, then `send()`. `verifyEmail.send` and `stepUp.request` have no `prepare`: they are counted per user, for a user the application already holds, so their time tells nothing about who has an account. Five new compile-time refusals (160 in all).
  
  `@nxgt/janus-telemetry`: `prepare` is traced like any flow and writes `janus.mail.throttled` (`janus.mail.flow: magicLink.prepare`) past its limit; the `send()` of what it answers is traced as `janus.<type>.magicLink.prepare.send` and writes `janus.magicLink.sent` or `janus.signInCode.sent`, as `request` does. Needs `@nxgt/janus` 0.20 for the new flows.
  
  `@nxgt/janus-hono` and `@nxgt/janus-graphql`: docs only — the routes guide's code, link and reset routes, and the errors guide's mutation, use `prepare` in the request and `send()` after the answer.

- [#206](https://github.com/softistx/nxgt-janus/pull/206) [`9629708`](https://github.com/softistx/nxgt-janus/commit/962970815238b4e6684256c9e891b2e662d76b68) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Signing in on the application's own proof: `auth.<type>.signInProven(user, { device? })`.** For a user the application proved by its own means — an invitation token it issued and the person followed, a channel of its own — with no password, code or link. It finishes as every sign-in does and answers the same `SignedIn | SecondFactorRequired` union: an active second factor answers a challenge for `secondFactor.confirm`, a `device` answers `newDevice` and `deviceToken` and sends `user.newDeviceSignedIn` for a new one, and an inactive user is `USER_INACTIVE`. A malformed id, an unknown one, a deleted user or a user of another type is `NOT_FOUND`, as for `get`. It sends no e-mail, issues no token, counts in neither the mail nor the sign-in throttle, and spends nothing: links and codes already sent still work. It proves no e-mail.
  
  **Privileged**: janus checks no credential, so call it only after your server verified its proof, with the id from that proof's record — never with an id a request supplied. It replaces `magicLink.request` + `confirm` for accepting an invitation, which since 0.18 counted against the mail throttle per address: five anonymous requests for the invitee's address made the acceptance answer 429. `@nxgt/janus`: new type `ProvenSignInApi<U, Answer>`, on every user type; three new compile-time refusals (163 in all).
  
  `@nxgt/janus-telemetry`: `signInProven` is traced as `janus.<type>.signInProven` with `janus.signIn.status`, and writes `janus.signIn`, `janus.signIn.refused` or `janus.signIn.secondFactor` like the other sign-ins, marked `janus.signIn.proven: true`. Needs `@nxgt/janus` 0.20 for the new flow.

### Patch Changes

- Updated dependencies [[`e064597`](https://github.com/softistx/nxgt-janus/commit/e0645973a37b64ddd47aa4540fd195172888f9b6), [`9629708`](https://github.com/softistx/nxgt-janus/commit/962970815238b4e6684256c9e891b2e662d76b68)]:
  - @nxgt/janus@0.20.0

## 0.9.1

### Patch Changes

- Updated dependencies [[`3a4ecaa`](https://github.com/softistx/nxgt-janus/commit/3a4ecaada09a5063c9c803bab383f9c8d2fcb5e3)]:
  - @nxgt/janus@0.19.0

## 0.9.0

### Minor Changes

- [#198](https://github.com/softistx/nxgt-janus/pull/198) [`62a838f`](https://github.com/softistx/nxgt-janus/commit/62a838fe2bbb25743c556c80e7c3bd4bc8a49232) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Behaviour change — the requests that hand out something to e-mail are now throttled, on by default.** Past five requests of one flow in a 10-minute window, `magicLink.request`, `signInCode.request` and `resetPassword.request` — counted **per address**, normalised, whatever the user type — and `verifyEmail.send` and a `stepUp.request` that e-mails a code — counted **per user** — throw `MailThrottledError`, code `MAIL_THROTTLED` (`statusOf` → 429), with `retryAfter`, the seconds until the next window, and **issue nothing**: no token, code or challenge is minted, and **nothing is spent — the last link or code sent still works**, whoever asked for it, so somebody asking for an address in a loop cannot lock its owner out: the owner's last e-mail confirms. The default window, `'10m'`, is no longer than the shortest default token lifetime (`signInCode` and `stepUp`), so under the default lifetimes the last one sent outlives the refusal; a window longer than a lifetime you set leaves a gap. Each flow counts on its own. An address nobody holds is counted before anything is looked up and refused alike past the limit — under it, it still answers `null` — so being throttled never tells who has an account. A step-up confirmed with the app sends nothing and is not counted. Nothing locks: the next window answers again. The message is `<call>: too many e-mails asked for this address — the last one sent still works; use it, or wait for the next window` (or `… for this user — …`): tell the visitor to use the last e-mail they received. One client asking for many addresses is not counted — janus never sees an IP — so keep a per-client ceiling of your own: `@nxgt/redis` 0.5.0 and later has `defineRateLimit` and `bindRateLimit`, whose `enforce()` throws `GuardError` `RATE_LIMITED` with a `retryAfter` in milliseconds. `janus({ mail: { throttle: { attempts, window } } })` changes the limit, and **`mail: { throttle: false }` turns it off** — a test suite that makes more than five of one request for one address or user over a `fixedClock` needs one or the other. The counts live in the tokens store as `secondFactor` tokens named by a keyed hash of the flow and the address or user — no change for adapters; a flushed or evicting Redis forgets them, and on PostgreSQL they add a row per flow, address and window to the lapsed tokens to delete on a schedule. **A tokens store that cannot count now fails those requests with `STORE_FAILED`** (fail closed), and issues nothing. `JanusErrorCode` gains `MAIL_THROTTLED` and `JanusErrorStatus` gains `429`: a `switch` over either that is exhaustive stops compiling until it handles them. New exports: `MailThrottledError`, `MailConfig`, `MailThrottleConfig`. Five new compile-time refusals (152 in all). `@nxgt/janus-hono`: `bodyOf()` answers `{ code: 'MAIL_THROTTLED', retryAfter }` and `janusErrors()` answers 429 with a `Retry-After` header. `@nxgt/janus-graphql`: `janusGraphQLError()` answers status 429, the message `Too many requests, retry later`, `retryAfter` in `extensions` and a `Retry-After` header in `extensions.http.headers`. `@nxgt/janus-telemetry`: `MAIL_THROTTLED` is a refusal, so its span stays `ok`, and a throttled request writes a `janus.mail.throttled` warning with `janus.mail.flow` and `janus.mail.retryAfter` — never the address.

### Patch Changes

- Updated dependencies [[`62a838f`](https://github.com/softistx/nxgt-janus/commit/62a838fe2bbb25743c556c80e7c3bd4bc8a49232), [`9fd9e98`](https://github.com/softistx/nxgt-janus/commit/9fd9e987226994c551ae49b27277f52eba605f03)]:
  - @nxgt/janus@0.18.0

## 0.8.0

### Minor Changes

- [#181](https://github.com/softistx/nxgt-janus/pull/181) [`c0a91ca`](https://github.com/softistx/nxgt-janus/commit/c0a91ca63f7baf8285bc6a73f8cad50410531070) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A sign-in from a new device is marked: the `janus.signIn` log carries `janus.signIn.newDevice: true` when the answer's `newDevice` is — from `signIn`, `signInCode.confirm`, `magicLink.confirm`, `secondFactor.confirm` and `secondFactor.recover`. The device token is never written.

### Patch Changes

- Updated dependencies [[`c0a91ca`](https://github.com/softistx/nxgt-janus/commit/c0a91ca63f7baf8285bc6a73f8cad50410531070)]:
  - @nxgt/janus@0.17.0

## 0.7.1

### Patch Changes

- Updated dependencies [[`530e301`](https://github.com/softistx/nxgt-janus/commit/530e301eaf523af0b4f1d637e1990564bde70489), [`fba19d4`](https://github.com/softistx/nxgt-janus/commit/fba19d47836fb4dfbe11df7e5a184284082ac061), [`819c954`](https://github.com/softistx/nxgt-janus/commit/819c95494bdefe372284ef25a630c3f601d7765a)]:
  - @nxgt/janus@0.16.0

## 0.7.0

### Minor Changes

- [#171](https://github.com/softistx/nxgt-janus/pull/171) [`203190f`](https://github.com/softistx/nxgt-janus/commit/203190f032dbd2f451f28a244f85ff57f0502713) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Sign-in links in the audit trail, for `@nxgt/janus` 0.15's `magicLink`:
  
  - `janus.magicLink.sent` when `magicLink.request` issued a link — never its token, nor the address; nothing when it answered `null`.
  - A sign-in by link is `janus.signIn` with `janus.signIn.magicLink: true`, and each refusal of `magicLink.confirm` a `janus.signIn.refused` with the same mark and its `janus.refusal` code. A link that asks for the second factor is `janus.signIn.secondFactor`.
  - The `magicLink.confirm` span records `janus.signIn.status`, `signedIn` or `secondFactor`, as `signIn`'s and `signInCode.confirm`'s do.
  
  Without this release, sign-ins by link are missing from the audit trail.

### Patch Changes

- Updated dependencies [[`c69356d`](https://github.com/softistx/nxgt-janus/commit/c69356da514446558f728ac45981aaecef88be1d), [`3468e6b`](https://github.com/softistx/nxgt-janus/commit/3468e6b1e010e2e50cb0e2e0cf299f469aadf906)]:
  - @nxgt/janus@0.15.0

## 0.6.0

### Minor Changes

- [#169](https://github.com/softistx/nxgt-janus/pull/169) [`b3c2487`](https://github.com/softistx/nxgt-janus/commit/b3c248732df07bac2d5ca4e8d218092b491b7b10) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Behaviour change — `signIn` now throttles password guessing, on by default.** Past ten passwords tried at one login in a 15-minute window, `signIn` answers `CREDENTIALS_INVALID` with `reason: 'throttled'` and `retryAfter` — the seconds until the next window — **even for the right password**, until the window ends. Nothing locks: the next window signs in. A login nobody holds is counted as a registered one is, so the throttle does not reveal which logins exist; a password sign-in that opens a session starts the login's count again — with a second factor active, only its code or a recovery code does, so the password alone buys no more than ten challenges per window; the count is taken before anything is compared, so of twenty passwords tried at once exactly ten are. `janus({ signIn: { throttle: { attempts, window } } })` changes the limit, and **`signIn: { throttle: false }` turns it off** — a test suite that tries more than ten wrong passwords at one login over a `fixedClock` needs one or the other. The counts live in the tokens store as `secondFactor` tokens named by a keyed hash of the login — no change for adapters, and a flushed or evicting Redis forgets them. **On PostgreSQL, lapsed tokens are never collected**: every login tried, registered or not, adds a row per window, so schedule `delete from tokens where expires_at < now() - interval '1 hour'` (schema-qualified if your tables have their own schema). Somebody who knows a login can keep its password sign-in shut by trying ten passwords every window; a sign-in code, when wired, still opens it. **A tokens store that cannot count now fails every password sign-in with `STORE_FAILED`** (fail closed), where before `signIn` read no token. `JanusError` gains `retryAfter`, and `CredentialRefusal` gains `'throttled'`: a `switch` over it that is exhaustive stops compiling until it handles it. Six new compile-time refusals (137 in all). This corrects 0.13.0's note that nothing counts failed passwords: `signIn` now counts them per login, and the passwords guide says so; a limiter per client is still yours. `@nxgt/janus-hono`: `bodyOf()` answers a throttled refusal `{ code, retryAfter }` and `janusErrors()` adds a `Retry-After` header. `@nxgt/janus-graphql`: `janusGraphQLError()` puts `retryAfter` in `extensions` and a `Retry-After` header in `extensions.http.headers`. `@nxgt/janus-telemetry`: a throttled sign-in is a `janus.signIn.throttled` warning with `janus.signIn.retryAfter`, instead of `janus.signIn.refused`.

### Patch Changes

- Updated dependencies [[`f171ae3`](https://github.com/softistx/nxgt-janus/commit/f171ae3abed8780e9cf61999daf48a3d2cd192ef), [`b3c2487`](https://github.com/softistx/nxgt-janus/commit/b3c248732df07bac2d5ca4e8d218092b491b7b10)]:
  - @nxgt/janus@0.14.0

## 0.5.1

### Patch Changes

- Updated dependencies [[`fac44ba`](https://github.com/softistx/nxgt-janus/commit/fac44baa935d90c451d05b942c8158606da2f1b2)]:
  - @nxgt/janus@0.13.0

## 0.5.0

### Minor Changes

- [#158](https://github.com/softistx/nxgt-janus/pull/158) [`628385f`](https://github.com/softistx/nxgt-janus/commit/628385f476826095b9fc7fb8483f466c99b22fdc) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A step-up is written: `janus.stepUp.asked` (info, with `janus.stepUp.via` — `email` or `secondFactor`), `janus.stepUp.confirmed` (info) and `janus.stepUp.refused` (**warn**, with `janus.refusal` and, for `CODE_INVALID`, `janus.secondFactor.attemptsLeft`), each with the `user.id` — never the code nor the challenge. The `stepUp.confirm` span names the session's user, not the session's id. `STEP_UP_REQUIRED`, from `assertFresh`, is a refusal: the span stays `ok`.

### Patch Changes

- Updated dependencies [[`87852d5`](https://github.com/softistx/nxgt-janus/commit/87852d5652adcc9a980d9a5f700d27defadffcd7), [`1c7d59e`](https://github.com/softistx/nxgt-janus/commit/1c7d59eb7e74ee6e10c662af90fbd097a4132199)]:
  - @nxgt/janus@0.12.0

## 0.4.1

### Patch Changes

- Updated dependencies [[`9e4bbf5`](https://github.com/softistx/nxgt-janus/commit/9e4bbf53891d98be7291f2e7589a5451903bfa73)]:
  - @nxgt/janus@0.11.0

## 0.4.0

### Minor Changes

- [#146](https://github.com/softistx/nxgt-janus/pull/146) [`a5bc514`](https://github.com/softistx/nxgt-janus/commit/a5bc5147313fa73cbd3f848d2636438bc844896d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Recovery codes in the audit trail. A sign-in by `secondFactor.recover` is a `janus.signIn` with `janus.signIn.recoveryCode: true` and `janus.secondFactor.recoveryCodesLeft`, a count and never a code; its refusals are `janus.signIn.refused` with the same mark. `regenerateRecoveryCodes` writes `janus.secondFactor.recoveryCodesRegenerated` with the `user.id` it was called for. No recovery code reaches a span or an event.

### Patch Changes

- Updated dependencies [[`af8bf10`](https://github.com/softistx/nxgt-janus/commit/af8bf104d671f17a843d672ae86ae9ddad2559fb), [`7a419b9`](https://github.com/softistx/nxgt-janus/commit/7a419b9989de593b354dbf1ffdf6791202be6c0b), [`0789c39`](https://github.com/softistx/nxgt-janus/commit/0789c39bcc86f0b14738032020254b2d9465da0f), [`c9bcfe0`](https://github.com/softistx/nxgt-janus/commit/c9bcfe0ff6eff1347f6116a773be2df9d3893fa6)]:
  - @nxgt/janus@0.10.0

## 0.3.5

### Patch Changes

- Updated dependencies [[`0be654f`](https://github.com/softistx/nxgt-janus/commit/0be654f2fb2d02186cf68cab070d59b8b039d129)]:
  - @nxgt/janus@0.9.0

## 0.3.4

### Patch Changes

- [#92](https://github.com/softistx/nxgt-janus/pull/92) [`a0efa15`](https://github.com/softistx/nxgt-janus/commit/a0efa15954c723fe11678db2cb1e6f1f8cf470b0) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Peer `@nxgt/telemetry` by `>=0.2.1 <1` instead of `^0.2.1`, which on a `0.x` version admitted `0.2.x` only: a later minor of `@nxgt/telemetry` no longer raises a peer conflict. The README now states that range exactly.

## 0.3.3

### Patch Changes

- [#88](https://github.com/softistx/nxgt-janus/pull/88) [`f110240`](https://github.com/softistx/nxgt-janus/commit/f110240ee02a4ce3b34b1313c172d3de5d3b5bb9) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the README gains "Type safety, counted": the six plausible mistakes `test/types/instrument.ts` measures — three refusals of `@nxgt/janus` that survive instrumenting, and three of this package's own.
- Updated dependencies [[`24b2067`](https://github.com/softistx/nxgt-janus/commit/24b20673eea1f96316a216b2b2c973bbd493330e)]:
  - @nxgt/janus@0.8.6

## 0.3.2

### Patch Changes

- Updated dependencies [[`206c2f0`](https://github.com/softistx/nxgt-janus/commit/206c2f0a2c496b964199a9f3cce5fb9d379cb1a2)]:
  - @nxgt/janus@0.8.0

## 0.3.1

### Patch Changes

- [#66](https://github.com/softistx/nxgt-janus/pull/66) [`9061454`](https://github.com/softistx/nxgt-janus/commit/9061454e31b6a96097bf44467f99e67c32c86c0f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - At most one sign-in code live per user, and challenges that end when they should.
  
  - **At most one sign-in code is live per user.** `signInCode.request` issues its code, then spends every other challenge of that user, so only the code in the last e-mail works and an earlier one answers `TOKEN_SPENT`. Requests that race cannot each keep a code: at most one survives. Rate-limit `request` per address, because every call sends an e-mail and cancels the code before it.
  - **Writing a password ends the sign-ins left waiting on a second factor.** `resetPassword.confirm`, `setPassword` and `changePassword` spend every open `secondFactor` challenge of the user, so whoever had the old password cannot finish a sign-in they started with it.
  - **A sign-in that is still running when the password is written is refused.** `signIn` reads the user again once it has answered. If the password it verified is no longer theirs, it revokes the session it opened, or spends its challenge, and throws `CREDENTIALS_INVALID`. A hash rewritten for the same password is not a change.
  - **Another user type's `confirm` spends a challenge at its fifth attempt**, as a fifth wrong code does. This applies to `secondFactor.confirm` and `signInCode.confirm`. Calls after that answer `TOKEN_SPENT`, where they used to answer `CODE_INVALID` with `attemptsLeft: 0`.
  - **`verifyEmail.confirm` and `resetPassword.confirm` check the e-mail again on the record they write.** An address changed while the link was being redeemed answers `TOKEN_STALE`, and nothing is written.
  - **`SecondFactorRequired` carries `userId`**, for your logs and rate limits. Answer the visitor the challenge alone.
  - **For adapter authors:** `TokenStore` gains `spendUserTokens(userId, kind, at, except?)`. It spends the unspent tokens of one user and one kind, except the one whose hash is `except`, and answers how many. It never spends a token that a racing `consumeToken` also spends. The conformance suite has four new cases (49 in all), including its outage case. `@nxgt/janus-drizzle`, `@nxgt/janus-mongo` and `@nxgt/janus-redis` implement it, with no migration, sync or new Redis command. The port also now states something the core relies on: a read sees every write that completed before it, so never read from a secondary or a read replica. No suite can check this.
  - **janus-telemetry:** `janus.signIn.secondFactor` carries the `user.id` of the user asked for a code.
- Updated dependencies [[`9061454`](https://github.com/softistx/nxgt-janus/commit/9061454e31b6a96097bf44467f99e67c32c86c0f)]:
  - @nxgt/janus@0.7.0

## 0.3.0

### Minor Changes

- [#64](https://github.com/softistx/nxgt-janus/pull/64) [`6e06d6f`](https://github.com/softistx/nxgt-janus/commit/6e06d6f918044454f1ea8144b1909c1be57e7579) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Sign in with a code sent by e-mail, with no password needed.
  
  - `auth.<type>.signInCode.request(email)` answers `{ code, challenge, email, expiresAt, user }`. It answers `null` when nobody holds that e-mail or the user is inactive, and never says which. Send `code` by e-mail, and keep `challenge` with the visitor.
  - `auth.<type>.signInCode.confirm(challenge, code)` checks the code, marks the e-mail verified and signs the user in. A user with an active second factor is still asked for it.
  - The code is six digits and lives ten minutes (`tokens.signInCode`). It takes five attempts, counted by the store before the code is compared. Only its hash is stored, keyed by the challenge.
  - **Rate-limit `request` per e-mail and per client.** Every call issues a new challenge with five attempts of its own, so the attempts bound one challenge, not one account.
  - It exists on every user type with an e-mail, including one without a password.
  - **janus-telemetry:** a new `janus.signInCode.sent` event. A sign-in by code is a `janus.signIn` event with `janus.signIn.code: true`, and a refused code is a `janus.signIn.refused` warning, marked the same way. Neither the code nor the challenge is ever written.
  - **janus-hono:** the routes guide shows a sign-in by code.

### Patch Changes

- Updated dependencies [[`6e06d6f`](https://github.com/softistx/nxgt-janus/commit/6e06d6f918044454f1ea8144b1909c1be57e7579)]:
  - @nxgt/janus@0.6.0

## 0.2.0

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

### Patch Changes

- Updated dependencies [[`daa00a1`](https://github.com/softistx/nxgt-janus/commit/daa00a196bd1935d8d53cdb6481367e41e65ee4d)]:
  - @nxgt/janus@0.5.0

## 0.1.2

### Patch Changes

- Updated dependencies [[`23c5801`](https://github.com/softistx/nxgt-janus/commit/23c5801d801bb927b137da7f88d6abfee853900d)]:
  - @nxgt/janus@0.4.0

## 0.1.1

### Patch Changes

- [#58](https://github.com/softistx/nxgt-janus/pull/58) [`93c1530`](https://github.com/softistx/nxgt-janus/commit/93c1530a5a1ae406dbc345e1c20a81da4f074272) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The audit trail records a subject as `permissions()` reads it. `janus.subject.relation` was set whenever the subject had a `relation` field, so a user with such a field was logged as a subject set that was never stored. It is now set only for a real set: one `setOf()` made, or `{ type, id, relation }` on an object type. The user types come from the instance's `model`. Needs `@nxgt/janus` 0.3.0, for `isSetOf`.
- Updated dependencies [[`9c64782`](https://github.com/softistx/nxgt-janus/commit/9c64782611e21e6e62d5cd332b48f982f2cbbc63)]:
  - @nxgt/janus@0.3.0

## 0.1.0

### Minor Changes

- [#55](https://github.com/softistx/nxgt-janus/pull/55) [`ebe6b61`](https://github.com/softistx/nxgt-janus/commit/ebe6b6102bde1d78e52991ba9a41f019ac92452e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The first release: `instrumentJanus` and `instrumentPermissions` wrap an instance of `@nxgt/janus` so that every flow and every permission check is a span, and the security events worth an audit trail are recorded — never a login, an e-mail, a password, a session token, a one-time token or a session id.

### Patch Changes

- Updated dependencies [[`b04520d`](https://github.com/softistx/nxgt-janus/commit/b04520df723cedb49863058d10124ee0968dd904)]:
  - @nxgt/janus@0.2.2
