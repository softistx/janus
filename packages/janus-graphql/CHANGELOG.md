# @nxgt/janus-graphql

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

- [#1244](https://github.com/softistx/janus/pull/1244) [`2f37188`](https://github.com/softistx/janus/commit/2f371884c829a483d2e634d999e3bfda1d12a4f8) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `janusGraxia()` now accepts a schema another guard built from the one `guardGraxiaSchema()` returned (with `mapSchema()` or `toConfig()`), so two schema guards can be stacked: `otherGuard(guardGraxiaSchema(schema, options))`. It checks each field under `@authenticated`, `@fresh` or `@permission` instead of the schema object: a field or a directive added after the guard still refuses the start, and the `TypeError` now names the field (`Query.me is under … but its guard is missing`). Keep the other guard wrapping the resolvers: one that replaces a `resolve` without calling it cannot be detected. Also refused now: a code-first schema declaring the directives in `extensions.directives` and never guarded, which used to start open.

## 0.39.7

### Patch Changes

- Updated dependencies [[`7826cf6`](https://github.com/softistx/janus/commit/7826cf6131936746538ae9ee5356f84627a420b6)]:
  - @softistx/janus@0.102.0

## 0.39.6

### Patch Changes

- Updated dependencies [[`6337a68`](https://github.com/softistx/janus/commit/6337a68c1ef81392be40f30f8d73f2c866ebe275)]:
  - @softistx/janus@0.101.0

## 0.39.5

### Patch Changes

- Updated dependencies [[`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4), [`c21041b`](https://github.com/softistx/janus/commit/c21041b5fd4f89cefd81d4e20ead7445d014658f), [`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4)]:
  - @softistx/janus@0.100.0

## 0.39.4

### Patch Changes

- Updated dependencies [[`d1098c5`](https://github.com/softistx/janus/commit/d1098c5b860144048da22348c8c6418471589cbe)]:
  - @softistx/janus@0.99.0

## 0.39.3

### Patch Changes

- Updated dependencies [[`7ec09fd`](https://github.com/softistx/janus/commit/7ec09fdf2c5185b3bead8cd39e62e6cccb92ab0b)]:
  - @softistx/janus@0.98.0

## 0.39.2

### Patch Changes

- Updated dependencies [[`74f98cf`](https://github.com/softistx/janus/commit/74f98cf79fdb520f63a059da512f4925d441dcbb)]:
  - @softistx/janus@0.97.0

## 0.39.1

### Patch Changes

- Updated dependencies [[`90870e6`](https://github.com/softistx/janus/commit/90870e6d47f9334ce27c5b7c407602d53cb65c07)]:
  - @softistx/janus@0.96.0

## 0.39.0

### Minor Changes

- [#1183](https://github.com/softistx/janus/pull/1183) [`29e44f7`](https://github.com/softistx/janus/commit/29e44f71f553cc20abad0dbe3f220f59b444972c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A second-factor sign-in can be refused by policy before it opens anything. `secondFactor.confirm`, `secondFactor.recover` and `secondFactor.confirmPasskey` take a `guard(user)` option (`SecondFactorSignInOptions`), run once the code (or the passkey assertion) matched and before the challenge is spent, the factor written or any session or device token created. `secondFactorResolvers({ signInGuard })` wires it to `confirmSecondFactor` and `recoverSecondFactor`, and `passkeyResolvers({ signInGuard })` now also guards `confirmSecondFactorPasskey` (and no longer requires `firstFactor: true`), as `(user, ctx) => void | Promise<void>`, the shape of `passkeyResolvers({ signInGuard })`: a throwing guard queues no session cookie and no device-trust cookie. Needs `@softistx/janus` with the `guard` option.

### Patch Changes

- Updated dependencies [[`29e44f7`](https://github.com/softistx/janus/commit/29e44f71f553cc20abad0dbe3f220f59b444972c)]:
  - @softistx/janus@0.95.0

## 0.38.18

### Patch Changes

- Updated dependencies [[`5fca848`](https://github.com/softistx/janus/commit/5fca848ff32dddf86d5114b60994505676399d0d)]:
  - @softistx/janus@0.94.0

## 0.38.17

### Patch Changes

- Updated dependencies [[`73fd292`](https://github.com/softistx/janus/commit/73fd29213c5ec8366a2be61be78f94ebf54ba590)]:
  - @softistx/janus@0.93.0

## 0.38.16

### Patch Changes

- Updated dependencies [[`398b5a1`](https://github.com/softistx/janus/commit/398b5a1c5091f34be5b6beca8910e500260a9ee6)]:
  - @softistx/janus@0.92.0

## 0.38.15

### Patch Changes

- Updated dependencies [[`5b47c71`](https://github.com/softistx/janus/commit/5b47c7108c65775256178c22e9d3b08033bb2968)]:
  - @softistx/janus@0.91.0

## 0.38.14

### Patch Changes

- Updated dependencies [[`b834a9f`](https://github.com/softistx/janus/commit/b834a9f76d7e7dc406b0c363ad18aa9ce0ae481a)]:
  - @softistx/janus@0.90.0

## 0.38.13

### Patch Changes

- [#1132](https://github.com/softistx/janus/pull/1132) [`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Publish on npmjs with public access: no token or scope mapping is needed to install. The published tarballs no longer carry the declaration files of the conformance fixtures.
- Updated dependencies [[`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549)]:
  - @softistx/janus@0.89.3

## 0.38.12

### Patch Changes

- Updated dependencies [[`55e35a3`](https://github.com/softistx/janus/commit/55e35a3acdac04142a0892775adf6fadbe90894e)]:
  - @softistx/janus@0.89.0

## 0.38.11

### Patch Changes

- Updated dependencies [[`3c3a6a8`](https://github.com/softistx/janus/commit/3c3a6a8760f7f46293a28bd19dce4f41201c0b28)]:
  - @softistx/janus@0.88.0

## 0.38.10

### Patch Changes

- Updated dependencies [[`a729972`](https://github.com/softistx/janus/commit/a729972295c2a399ddade144c9ef16da89fbf82b)]:
  - @softistx/janus@0.87.0

## 0.38.9

### Patch Changes

- Updated dependencies [[`314f05c`](https://github.com/softistx/janus/commit/314f05cdddd0365c8469d488bbd0f6767d60a5e8)]:
  - @softistx/janus@0.86.0

## 0.38.8

### Patch Changes

- [#1086](https://github.com/softistx/janus/pull/1086) [`5d0de7e`](https://github.com/softistx/janus/commit/5d0de7e929b1a66c11d343e640e92a5363ff84f6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept `@softistx/graxia` 0.19 and 0.20 as peers.

## 0.38.7

### Patch Changes

- Updated dependencies [[`850d308`](https://github.com/softistx/janus/commit/850d308eb6c1ca3843321b53b2ee3a2743decd8b)]:
  - @softistx/janus@0.85.0

## 0.38.6

### Patch Changes

- Updated dependencies [[`6865ebb`](https://github.com/softistx/janus/commit/6865ebb0cbbd7145a25cac65b21016507b2a4f6a)]:
  - @softistx/janus@0.84.0

## 0.38.5

### Patch Changes

- [#1072](https://github.com/softistx/janus/pull/1072) [`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Edit and replace a service key without losing its owner's integrations. `apiKeys.updateOwned(current, owner, id, { name?, scopes?, details? })` changes a standing service key, token and expiry kept. `apiKeys.rotateOwned(current, owner, id, { lifetime, grace?, name?, scopes?, details? })` inserts a new key (the overrides apply to it only) and ends the old one: at once for `grace` `0` or absent, otherwise at the earlier of its expiry and now plus `grace`, with the new key's id in the old key's `replacedBy`. A key in grace still counts against `service.maxActive` (the key being rotated excepted, so live tokens stay at most `maxActive` plus one), and a new `service.maxGrace` (default `'7d'`) caps `grace`, a longer one being refused `API_KEY_INVALID` with `field: 'grace'`; a replaced key is not in `expiring`. An edit cannot land on a replaced key: `updateApiKey` answers `null` for one. A new 409 `API_KEY_NOT_STANDING` answers a key that is revoked, lapsed or already replaced, and two concurrent rotations of one key leave one winner. Both calls need the new optional store capability `updateApiKey` (`ApiKeyUpdateMethods`), with `update` conformance cases and `ApiKeyStoreCapabilities.update`; the memory and MongoDB stores have it, and `@softistx/janus-kit`'s `KitApiKeyStore` includes it. `@softistx/janus-drizzle` stores it in a new nullable `replaced_by` column: run `alter table api_keys add column replaced_by text collate "C";` (see its migration guide). `@softistx/janus-hono`, `@softistx/janus-graphql` and `@softistx/janus-telemetry` know the new error code. The `createService`, `updateOwned` and `rotateOwned` messages now name their own call. User keys are not covered yet.
- Updated dependencies [[`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188)]:
  - @softistx/janus@0.83.0

## 0.38.4

### Patch Changes

- Updated dependencies [[`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a)]:
  - @softistx/janus@0.82.0

## 0.38.3

### Patch Changes

- [#1066](https://github.com/softistx/janus/pull/1066) [`27614eb`](https://github.com/softistx/janus/commit/27614eb3790b71714c689e3ec2039576dd74b8a1) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The optional peer `@softistx/graxia` now accepts `^0.18.0` beside `^0.15.0 || ^0.16.0 || ^0.17.0`; the `/graxia` entry point is unchanged.

## 0.38.2

### Patch Changes

- [#1053](https://github.com/softistx/janus/pull/1053) [`09fd454`](https://github.com/softistx/janus/commit/09fd454011d5036e821fdddd0c0c1daa29f0d2a0) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept `@softistx/graxia` 0.17 (peer `^0.15.0 || ^0.16.0 || ^0.17.0`).
- Updated dependencies [[`85d4a44`](https://github.com/softistx/janus/commit/85d4a4466a67c3368acced541af9113d0d4fbc8e)]:
  - @softistx/janus@0.81.0

## 0.38.1

### Patch Changes

- [#1044](https://github.com/softistx/janus/pull/1044) [`35736c4`](https://github.com/softistx/janus/commit/35736c4607633f835b9c3c4e9c8de38264f2d668) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept `@softistx/graxia` 0.16 as a peer (`^0.15.0 || ^0.16.0`); the graxia plugin already sets results through `setResult`, so nothing changes for consumers.

## 0.38.0

### Minor Changes

- [#1016](https://github.com/softistx/nxgt-janus/pull/1016) [`4e52b62`](https://github.com/softistx/nxgt-janus/commit/4e52b62476fce7ecd051c49d2d52f4406d2439de) Thanks [@SteveGT96](https://github.com/SteveGT96)! - graxia moved to the `@softistx` scope: the optional peer is now `@softistx/graxia` `^0.15.0` (was `@graxia/core` `^0.9.0 || … || ^0.14.0`), and `@softistx/janus-graphql/graxia` imports from it. An app on graxia swaps `@graxia/core` for `@softistx/graxia@^0.15.0` and its imports; nothing else changes. Apps still on `@graxia/core` stay on janus-graphql 0.37.

## 0.37.3

### Patch Changes

- [#1014](https://github.com/softistx/nxgt-janus/pull/1014) [`729024c`](https://github.com/softistx/nxgt-janus/commit/729024c10d1d6354ff61daf6cf9163415eae1e95) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept `@graxia/core` 0.14 as the optional peer (`^0.9.0 || ^0.10.0 || ^0.11.0 || ^0.12.0 || ^0.13.0 || ^0.14.0`). `janusGraxia` needs no change: it has no `onParams` header check, so WebSocket operations are unaffected.

## 0.37.2

### Patch Changes

- [#1012](https://github.com/softistx/nxgt-janus/pull/1012) [`db20028`](https://github.com/softistx/nxgt-janus/commit/db20028e7d2adc0a637b72d71676e57c470f3b85) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept `@graxia/core` 0.13 as the optional peer (`^0.9.0 || ^0.10.0 || ^0.11.0 || ^0.12.0 || ^0.13.0`). `janusGraxia` needs no change.

## 0.37.1

### Patch Changes

- [#1010](https://github.com/softistx/nxgt-janus/pull/1010) [`620b8d1`](https://github.com/softistx/nxgt-janus/commit/620b8d1d0e4d57b4ddd96f15d49370175757fbfd) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The optional peer `@graxia/core` accepts `^0.9.0 || ^0.10.0 || ^0.11.0 || ^0.12.0`, so an app on `@graxia/core` 0.12 no longer gets an unmet peer or an npm `ERESOLVE`.

## 0.37.0

### Minor Changes

- [#1008](https://github.com/softistx/nxgt-janus/pull/1008) [`b037b5e`](https://github.com/softistx/nxgt-janus/commit/b037b5e5c6d29cf1477eadbbfd2933a5cc075373) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `janusGraxia({ mapCode })` maps the error codes of every result: a janus denial, an error that already carries a code, each event of a subscription and each `@defer`/`@stream` payload, which `janusGraxiaMaskError({ mapCode })` never reached since graxia gives `maskError` only the errors it masks. It uses graxia's `onResultChunk` (present in the `@graxia/core` 0.9 floor) and an `onExecute` after-hook, and maps an error once.

## 0.36.2

### Patch Changes

- [#1005](https://github.com/softistx/nxgt-janus/pull/1005) [`3a90fd9`](https://github.com/softistx/nxgt-janus/commit/3a90fd96e14c0a3234900410fa6ec07c38509ac8) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The optional peer `@graxia/core` accepts `^0.9.0 || ^0.10.0 || ^0.11.0`, so an app on `@graxia/core` 0.11 no longer gets an unmet peer or an npm `ERESOLVE`.

## 0.36.1

### Patch Changes

- [#1003](https://github.com/softistx/nxgt-janus/pull/1003) [`c2c29ac`](https://github.com/softistx/nxgt-janus/commit/c2c29ace79919489389e6bd2cbec0fae30033b8b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The optional peer `@graxia/core` accepts `^0.9.0 || ^0.10.0`, so an app on `@graxia/core` 0.10 (as `@alxia/graphql`'s migration guide installs) no longer gets an unmet peer or an npm `ERESOLVE`.

## 0.36.0

### Minor Changes

- [#1001](https://github.com/softistx/nxgt-janus/pull/1001) [`d9d402f`](https://github.com/softistx/nxgt-janus/commit/d9d402fe27931e6dedd17bb8469ee57715de4815) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add a graxia entry point, `@softistx/janus-graphql/graxia`, for servers built on `@graxia/core` (what `@alxia/graphql` 0.17 serves GraphQL with): `janusGraxia(options)`, a plugin that puts `ctx.janus` on the context (`onContext`) and renews the session `Set-Cookie` on the response (`onResponse`) as `useJanus()` does under Yoga, with `auth` as an instance or a function of the context; `guardGraxiaSchema(schema, options)`, which applies `@authenticated`, `@fresh` and `@permission` before `createGraxia()` (the plugin refuses to start over a schema that uses them and was not guarded); and `janusGraxiaMaskError({ report?, fallback?, mapCode? })`, a `maskError` for `createGraxia()` with `janusMaskError()`'s behaviour. `@graxia/core` `^0.9.0` is an optional peer; the Yoga/envelop plugin is unchanged. [#1000](https://github.com/softistx/nxgt-janus/issues/1000)

## 0.35.1

### Patch Changes

- Updated dependencies [[`2b0dbe9`](https://github.com/softistx/nxgt-janus/commit/2b0dbe96c81b1f88e74588a84e65c45b3d9577fb)]:
  - @softistx/janus@0.80.0

## 0.35.0

### Minor Changes

- [#988](https://github.com/softistx/nxgt-janus/pull/988) [`d1f658e`](https://github.com/softistx/nxgt-janus/commit/d1f658e044dd15dc942b0b03c44c2e05a805f9c5) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `socialResolvers({ bindCallback })` completes the sign-in of a connection whose `redirectUri` is a function (`@softistx/janus-social` 0.10): `socialSignInComplete` calls `bindCallback(callback, { args, ctx })` and hands what it answers, `connections.callback(id, callback)`, to `social.complete`, so a callback is bound to the connection whose URL received it and one bound to another connection is refused. Without the option nothing is bound, as before.

## 0.34.0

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

## 0.33.0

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

## 0.32.1

### Patch Changes

- [#962](https://github.com/softistx/nxgt-janus/pull/962) [`43fea1d`](https://github.com/softistx/nxgt-janus/commit/43fea1d89aee68d530ec6dcfbca467f43111e8aa) Thanks [@SteveGT96](https://github.com/SteveGT96)! - docs(second-factor): the `method` field of the signed-in payload says the session's `amr` holds `otp` for `totp` and `rec` for `recovery` ([#960](https://github.com/softistx/nxgt-janus/issues/960)).
- Updated dependencies [[`43fea1d`](https://github.com/softistx/nxgt-janus/commit/43fea1d89aee68d530ec6dcfbca467f43111e8aa)]:
  - @softistx/janus@0.77.0

## 0.32.0

### Minor Changes

- [#954](https://github.com/softistx/nxgt-janus/pull/954) [`4729f1c`](https://github.com/softistx/nxgt-janus/commit/4729f1c5e7ad4844c10dfd4564cbfbf3fe1d96e7) Thanks [@SteveGT96](https://github.com/SteveGT96)! - feat: say which second factor opened the session. `secondFactor.confirm` answers `method: 'totp'`, `secondFactor.recover` `method: 'recovery'` and `secondFactor.confirmPasskey` `method: 'passkey'` (new types `SecondFactorProof` and `SecondFactorSignedIn`), so an application can alert on a recovery-code sign-in or record its own `amr` value. The session's `amr` is unchanged and the method is not stored on it. `confirmSecondFactor` and `recoverSecondFactor` in `@softistx/janus-graphql` answer a new `method` field (`totp` or `recovery`) on `SecondFactorSignedIn`, and `confirmSecondFactorPasskey` answers `method: "passkey"` on `PasskeySignedIn` (null after `passkeySignIn`).

### Patch Changes

- Updated dependencies [[`6c8f694`](https://github.com/softistx/nxgt-janus/commit/6c8f694068c68f763329089fb7b35f5a506da395), [`4729f1c`](https://github.com/softistx/nxgt-janus/commit/4729f1c5e7ad4844c10dfd4564cbfbf3fe1d96e7)]:
  - @softistx/janus@0.76.0

## 0.31.0

### Minor Changes

- [#946](https://github.com/softistx/nxgt-janus/pull/946) [`894273f`](https://github.com/softistx/nxgt-janus/commit/894273ff1f6883a2e75531146eeb1ed147fee420) Thanks [@SteveGT96](https://github.com/SteveGT96)! - feat: refuse a passkey sign-in by policy before any session exists. `auth.passkeys.signIn(challenge, response, { guard })` runs `guard(user)` once the assertion verified, before the passkey's use is recorded and before the session opens; `passkeyResolvers({ firstFactor: true, signInGuard })` exposes it as `signInGuard(user, ctx)` on `passkeySignIn`, so no session or cookie is created for a refused user. `@softistx/janus-graphql` now needs the `@softistx/janus` release that holds the option.

### Patch Changes

- Updated dependencies [[`49dcac4`](https://github.com/softistx/nxgt-janus/commit/49dcac49cdb8bfb3202f7390faf7e763bc927765), [`894273f`](https://github.com/softistx/nxgt-janus/commit/894273ff1f6883a2e75531146eeb1ed147fee420)]:
  - @softistx/janus@0.75.0

## 0.30.2

### Patch Changes

- Updated dependencies [[`554b1de`](https://github.com/softistx/nxgt-janus/commit/554b1de85689324f39aeb35929ea080fe82016e7)]:
  - @softistx/janus@0.74.0

## 0.30.1

### Patch Changes

- [#935](https://github.com/softistx/nxgt-janus/pull/935) [`d116dec`](https://github.com/softistx/nxgt-janus/commit/d116decfbb9d431e459e008cca9a8cc6add09ae6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - publish to registry.npmjs.org, public; README install section
- Updated dependencies [[`22938c0`](https://github.com/softistx/nxgt-janus/commit/22938c0fdcbe3e90c6f8e8ae5e8efa4d38e970fd)]:
  - @softistx/janus@0.73.1

## 0.30.0

### Minor Changes

- [#928](https://github.com/softistx/nxgt-janus/pull/928) [`26aac2f`](https://github.com/softistx/nxgt-janus/commit/26aac2facd7693466fb08d239354baa4911ed1fd) Thanks [@SteveGT96](https://github.com/SteveGT96)! - feat(janus-graphql): `secondFactorResolvers({ auth })` and `secondFactorViewerFields({ auth })` accept a function of the GraphQL context answering the instance that serves the request ([#914](https://github.com/softistx/nxgt-janus/issues/914)), as `passkeyResolvers()` and `socialResolvers()` do, for a server that builds one `janus()` instance per tenant. `SecondFactorAuthSource` is exported; `SecondFactorResolversOptions` takes a third type parameter for the context (default as before).
  
  Additive: an instance as `auth` is bound once at wiring, exactly as before. With a function, `null` or `undefined` is `UNAUTHENTICATED` and an instance with no `secondFactor` is a `TypeError` on that request, not at wiring. Give `useJanus()` the same function.

## 0.29.6

### Patch Changes

- Updated dependencies [[`c08989d`](https://github.com/softistx/nxgt-janus/commit/c08989dc80995a42b037c17f5273c29970370b6a)]:
  - @softistx/janus@0.73.0

## 0.29.5

### Patch Changes

- Updated dependencies [[`484100e`](https://github.com/softistx/nxgt-janus/commit/484100eb5b6fd10fc3b7f3278caf9bdf6bf2072b)]:
  - @softistx/janus@0.72.0

## 0.29.4

### Patch Changes

- Updated dependencies [[`ff9d162`](https://github.com/softistx/nxgt-janus/commit/ff9d162c77b0be6c6703a0ea6d3c156f54692782)]:
  - @softistx/janus@0.71.0

## 0.29.3

### Patch Changes

- Updated dependencies [[`fc6a247`](https://github.com/softistx/nxgt-janus/commit/fc6a24794c31ad9037ce8996d1eb6e17d7e52218)]:
  - @softistx/janus@0.70.0

## 0.29.2

### Patch Changes

- Updated dependencies [[`66fcbe0`](https://github.com/softistx/nxgt-janus/commit/66fcbe0600adb3dbb3715a0a17ec89fa657f7936), [`9dbdfd5`](https://github.com/softistx/nxgt-janus/commit/9dbdfd588b80ec5c2d6172284cc6551ec617dfb0)]:
  - @softistx/janus@0.69.0

## 0.29.1

### Patch Changes

- Updated dependencies [[`d521348`](https://github.com/softistx/nxgt-janus/commit/d521348143c93d2dea80dc115adfb640baf5278a)]:
  - @softistx/janus@0.68.0

## 0.29.0

### Minor Changes

- [#857](https://github.com/softistx/nxgt-janus/pull/857) [`3cd8a84`](https://github.com/softistx/nxgt-janus/commit/3cd8a8462932b8a4015886bcb54c9289b74bc62e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Say why an invitation code is refused. `INVITATION_INVALID` keeps its code and its `field: 'code'`, and now carries a `reason`: `unknown` (no such code), `expired` (pending past its lifetime), `accepted` or `revoked`, on `invitations.accept` and `invitations.preview`. `@softistx/janus` exports the `InvitationRefusal` type and sets `JanusError.reason`; `@softistx/janus-graphql` puts it in `extensions.reason` of an `INVITATION_INVALID` (and of no other code). A code the invitation of which cannot be told from an unknown one (an inactive account, a taken login, a claim lost to a concurrent write, a type no longer configured) stays `unknown`. The change is additive.

### Patch Changes

- Updated dependencies [[`3cd8a84`](https://github.com/softistx/nxgt-janus/commit/3cd8a8462932b8a4015886bcb54c9289b74bc62e)]:
  - @softistx/janus@0.67.0

## 0.28.5

### Patch Changes

- Updated dependencies [[`32d6288`](https://github.com/softistx/nxgt-janus/commit/32d6288c7538d9716d630f66fb84e63ce8dea046)]:
  - @softistx/janus@0.66.0

## 0.28.4

### Patch Changes

- Updated dependencies [[`8df5702`](https://github.com/softistx/nxgt-janus/commit/8df570286ff6b872b447cd623da576f9e423c409)]:
  - @softistx/janus@0.65.0

## 0.28.3

### Patch Changes

- [#779](https://github.com/softistx/nxgt-janus/pull/779) [`97acd77`](https://github.com/softistx/nxgt-janus/commit/97acd77293a600aee438bc57cc819b265180ea60) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Declarations are now emitted by TypeScript 7.

## 0.28.2

### Patch Changes

- [#775](https://github.com/softistx/nxgt-janus/pull/775) [`a82e6f3`](https://github.com/softistx/nxgt-janus/commit/a82e6f317b848288fcfdba01e2fc3976d55501af) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `invitationResolvers()` declares `authorize`, `sendInvitation` and `describeScope` as methods, as the API key resolvers do, so a hook may type `ctx` as the application's context (`YogaInitialContext & JanusContext<typeof auth, typeof access>`) and call `can(ctx, 'invite', …)` under `strictFunctionTypes`. The README, the invitations guide and the troubleshooting examples type `ctx`. Fixes [#737](https://github.com/softistx/nxgt-janus/issues/737)

## 0.28.1

### Patch Changes

- Updated dependencies [[`a7722d0`](https://github.com/softistx/nxgt-janus/commit/a7722d0c785e9f3f8cff4fa6d3549ad3d893f1b8)]:
  - @softistx/janus@0.64.0

## 0.28.0

### Minor Changes

- [#768](https://github.com/softistx/nxgt-janus/pull/768) [`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `apiKeys` and `revokeApiKey` use the core's `apiKeys.list(user, { bound })` and
  `apiKeys.get(id)` instead of reading the key history themselves: a bound page
  is one call of the core, and a revoke reads the key once before and once after.
  The `auth` given to `apiKeysResolvers` must have `apiKeys.get`, so it needs the
  `@softistx/janus` that adds it.

### Patch Changes

- Updated dependencies [[`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c)]:
  - @softistx/janus@0.63.0

## 0.27.3

### Patch Changes

- Updated dependencies [[`65505b7`](https://github.com/softistx/nxgt-janus/commit/65505b7a1d060365bb970d0114893c2989f71539)]:
  - @softistx/janus@0.62.0

## 0.27.2

### Patch Changes

- [#756](https://github.com/softistx/nxgt-janus/pull/756) [`048e792`](https://github.com/softistx/nxgt-janus/commit/048e7929218fd99c9c0bc86f271ac7faa5a18693) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `apiKeysTypeDefs` now describes every coordinate: the fields of `JanusApiKey` (`expiresAt`, `lastUsedAt` and `revokedAt` each have their own text), `JanusApiKeyBound`, `JanusApiKeyLifetimes`, `JanusApiKeyPage` and `JanusCreatedApiKey`, and the arguments of `createApiKey`, `revokeApiKey`, `apiKeys` and `boundApiKeys`, so an application whose schema check requires a description everywhere no longer fills them in. The `createApiKey` description says "Needs a recent step-up.". A spec holds that none is left undescribed.

- [#759](https://github.com/softistx/nxgt-janus/pull/759) [`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Install from npm.softistx.com; published to npm.softistx.com and GitHub Packages.
- Updated dependencies [[`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659)]:
  - @softistx/janus@0.61.1

## 0.27.1

### Patch Changes

- Updated dependencies [[`bf857ba`](https://github.com/softistx/nxgt-janus/commit/bf857ba7e89d42553d095c16f3c46743e3dd597f)]:
  - @softistx/janus@0.61.0

## 0.27.0

### Minor Changes

- [#739](https://github.com/softistx/nxgt-janus/pull/739) [`c5c5180`](https://github.com/softistx/nxgt-janus/commit/c5c5180110e3b04e0e99c4f58cace27a1ae70629) Thanks [@SteveGT96](https://github.com/SteveGT96)! - API keys over GraphQL. The opt-in SDL `apiKeysTypeDefs` (`graphql/janus-api-keys.graphqls`) and `apiKeysResolvers({ auth, lifetimes, authorize: { create, list, revoke }, bound? })`: `apiKeys` lists the caller's own keys, `boundApiKeys` every key bound to an object, `apiKeyLifetimes` the offered lifetimes; `createApiKey(name, lifetimeDays?, scopes?, boundTo?)` answers the secret once (`Cache-Control: no-store`) and `revokeApiKey(id, boundTo?)` revokes one. `JanusApiKey` answers `status` (`ACTIVE`, `REVOKED`, `EXPIRED`), `expiresAt` and `lastUsedAt`. Who may do what is the application's `authorize` hooks (`false` is `NOT_FOUND`); `bound(boundTo, ctx)` names the object a key is bound to. It needs `@softistx/janus` with bound API keys (`apiKeys.listBound`).

### Patch Changes

- Updated dependencies [[`7b318e2`](https://github.com/softistx/nxgt-janus/commit/7b318e2aa685e147cf2b03fc23b7a5e9ea0077f7), [`6b0e8d1`](https://github.com/softistx/nxgt-janus/commit/6b0e8d1437134794e053b6297f68e344f8c85e62)]:
  - @softistx/janus@0.60.0

## 0.26.1

### Patch Changes

- Updated dependencies [[`6526e13`](https://github.com/softistx/nxgt-janus/commit/6526e135ca4983c0e4eeffba8b3ad61a49bd86f2), [`75c2914`](https://github.com/softistx/nxgt-janus/commit/75c2914b4385713063ccbe46d2281428277205b2), [`0f3f0e5`](https://github.com/softistx/nxgt-janus/commit/0f3f0e5816dc7dfce8d148f0dfaeced5f32b8160)]:
  - @softistx/janus@0.59.0

## 0.26.0

### Minor Changes

- [#714](https://github.com/softistx/nxgt-janus/pull/714) [`bf5af76`](https://github.com/softistx/nxgt-janus/commit/bf5af76d60d07312117fb136e88b19413840eae8) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `socialResolvers({ auth })` accepts a `SocialAuthSource`: the instance, or a function of the GraphQL context answering the instance that serves the request (`null` or `undefined` for none), as `passkeyResolvers()` does. It runs on every social field; no instance, or one with no `social`, is `UNAUTHENTICATED`. A plain instance behaves as before, and the new `SocialAuthSource` type is exported.

## 0.25.3

### Patch Changes

- [#700](https://github.com/softistx/nxgt-janus/pull/700) [`3cc1970`](https://github.com/softistx/nxgt-janus/commit/3cc1970c3c02644557b4c905e324d644aa0df61c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `update` now refuses to move the e-mail of a user who holds a second factor (active or waiting) or at least one passkey ([#699](https://github.com/softistx/nxgt-janus/issues/699)). It throws the new `EmailChangeNeedsProofError` (`EMAIL_CHANGE_NEEDS_PROOF`, status 409) and writes nothing: the new address is unproved, and its first proof by code or link would drop the factor and the passkeys. Move such an e-mail with `changeEmail`, which proves the new address and keeps them. An `update` that keeps the e-mail (a change of case included), changes other fields, or targets a user with neither is unchanged. `passkeys.register` also re-reads the e-mail after its insert and withdraws the passkey when it stopped being proved. `janus-hono` and `janus-graphql` answer the code with its 409 through `statusOf`, and `janus-telemetry` records it as a refusal. An exhaustive switch over `JanusErrorCode` must handle `EMAIL_CHANGE_NEEDS_PROOF`.
- Updated dependencies [[`3cc1970`](https://github.com/softistx/nxgt-janus/commit/3cc1970c3c02644557b4c905e324d644aa0df61c)]:
  - @softistx/janus@0.58.0

## 0.25.2

### Patch Changes

- Updated dependencies [[`8422bd9`](https://github.com/softistx/nxgt-janus/commit/8422bd907dc35632bce7486dff8a204ba9296f05), [`c9fb89d`](https://github.com/softistx/nxgt-janus/commit/c9fb89d84a185790f674acc676558d6d1aa2150a)]:
  - @softistx/janus@0.57.0

## 0.25.1

### Patch Changes

- [#686](https://github.com/softistx/nxgt-janus/pull/686) [`75c2628`](https://github.com/softistx/nxgt-janus/commit/75c2628a9a00706f857c2b49ab8f22d9bbd24bcf) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `janus({ magicLink: { enabled: false } })` switches magic-link sign-in off ([#684](https://github.com/softistx/nxgt-janus/issues/684)). `magicLink.request`, `prepare` and `confirm` then throw the new `MagicLinkDisabledError` (`MAGIC_LINK_DISABLED`, status 404) before any store access, so nothing is counted, issued, spent or sent. `auth.magicLink.enabled` exposes the state so a UI can hide the button. The default is `true`: nothing changes for current consumers. `janus-hono` and `janus-graphql` answer the code with its 404 through `statusOf`, and `janus-telemetry` records it as a refusal, not a failure. An exhaustive switch over `JanusErrorCode` must handle `MAGIC_LINK_DISABLED`.
- Updated dependencies [[`75c2628`](https://github.com/softistx/nxgt-janus/commit/75c2628a9a00706f857c2b49ab8f22d9bbd24bcf)]:
  - @softistx/janus@0.56.0

## 0.25.0

### Minor Changes

- [#685](https://github.com/softistx/nxgt-janus/pull/685) [`b51f34b`](https://github.com/softistx/nxgt-janus/commit/b51f34b893492da08700e941bd51334fff27cd45) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `passkeyResolvers({ firstFactor: true })` now types `Query.passkeySignInOptions` and `Mutation.passkeySignIn` as defined, so they are callable without a guard ([#682](https://github.com/softistx/nxgt-janus/issues/682)). `PasskeyResolvers` takes the `firstFactor` flag as a type parameter, `PasskeyResolvers<F extends boolean = boolean>`; the default keeps the two fields optional, so existing uses of the bare type compile as before. Without `firstFactor: true` the fields stay optional.

## 0.24.2

### Patch Changes

- [#680](https://github.com/softistx/nxgt-janus/pull/680) [`e0f7d74`](https://github.com/softistx/nxgt-janus/commit/e0f7d74a671a964fb921bd72c9a91f2c6d7e1633) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Widen the peer ranges to `@graphql-tools/utils` `>=10.0.0 <14` and `@envelop/core` `^5.0.0 || ^6.0.0`; the tests now run on utils 13 and envelop 6. `janusMaskError()` now fits envelop 6's `useMaskedErrors` (which passes the context where Yoga and envelop 5 pass `isDev`): a context in third place is no longer read as `isDev`. New type `JanusMaskError`.

## 0.24.1

### Patch Changes

- Updated dependencies [[`6d88c18`](https://github.com/softistx/nxgt-janus/commit/6d88c18990daf2763cd7bfa48a39c8f7ba25f063)]:
  - @softistx/janus@0.55.0

## 0.24.0

### Minor Changes

- [#671](https://github.com/softistx/nxgt-janus/pull/671) [`7b49b40`](https://github.com/softistx/nxgt-janus/commit/7b49b40ac0342ea994def18796c5caad837e03c6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - First-factor passkey sign-in, and an auth instance chosen per request. The opt-in SDL `janusPasskeySignInTypeDefs` (also `graphql/janus-passkey-sign-in.graphqls`) adds `Query.passkeySignInOptions` and `Mutation.passkeySignIn`, and `passkeyResolvers({ auth, firstFactor: true })` resolves them over `auth.passkeys.signInOptions()` and `auth.passkeys.signIn()` (`janus({ passkeys: { firstFactor: true } })`): the session cookie, `answerToken`, `device` and the error mapping are those of `confirmSecondFactorPasskey`. `passkeyResolvers({ auth })` also takes a function of the GraphQL context answering the `janus()` instance that serves the request, as `useJanus({ auth })` does, so a multi-tenant server serves every passkey field from one schema; the fixed-instance form is unchanged. With `firstFactor: true` the instance needs no `secondFactor` (only `confirmSecondFactorPasskey` does, and then fails with a `TypeError`). New types `PasskeyAuthSource`, `PasskeyFirstFactorTypeApi`, `PasskeyFirstFactorSurface`, `PasskeyManageTypeApi` and `PasskeyManageSurface`.

### Patch Changes

- Updated dependencies [[`d0f2604`](https://github.com/softistx/nxgt-janus/commit/d0f2604bb71e947bc0612d65a8ed78217c35b74a), [`ef5450e`](https://github.com/softistx/nxgt-janus/commit/ef5450eb52ffa159540379cdfb152ab3e775f57a)]:
  - @softistx/janus@0.54.0

## 0.23.1

### Patch Changes

- Updated dependencies [[`2e43c66`](https://github.com/softistx/nxgt-janus/commit/2e43c66891cbfe6564183c794ec205168e78281b), [`7332dcf`](https://github.com/softistx/nxgt-janus/commit/7332dcf89946f18a7ba6b8cdbfd6cb18d650b28b)]:
  - @softistx/janus@0.53.0

## 0.23.0

### Minor Changes

- [#656](https://github.com/softistx/nxgt-janus/pull/656) [`69c71e7`](https://github.com/softistx/nxgt-janus/commit/69c71e78936ce30a99cd5a940957046107366d3b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `useJanus({ auth })` and `janusConnection({ auth })` accept a function of the request's context, `(ctx) => instance`, besides a `janus()` instance, so one GraphQL server serves several issuers and picks the instance per request (`ctx.request` over HTTP; the connection's `extra` and `connectionParams` over graphql-ws). It may be async, runs once per context when `user()` or `session()` first asks, and answers a `TypeError` when it returns nothing. `useJanus({ types })` names the user types the directives may use when there is no instance at start-up. A renewed session cookie is sent with the cookie of the instance that renewed it. A plain instance works as before. New types `AuthSource` and `AuthContext`.

### Patch Changes

- Updated dependencies [[`855ea05`](https://github.com/softistx/nxgt-janus/commit/855ea05e434c2361b21b986c88ab779e6375832d)]:
  - @softistx/janus@0.52.0

## 0.22.0

### Minor Changes

- [#629](https://github.com/softistx/nxgt-janus/pull/629) [`1bc6492`](https://github.com/softistx/nxgt-janus/commit/1bc6492179176ffe131d6b39ea8d4163070ae402) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `janusMaskError({ mapCode })` puts an application's own code (and optionally message and HTTP status) on any `GraphQLError` the mask returns, keeping nodes, path and `originalError`; and `janusErrorOf(error)` is exported: the `JanusError` under a resolver's error, or `undefined`. Fixes [#628](https://github.com/softistx/nxgt-janus/issues/628)

## 0.21.1

### Patch Changes

- Updated dependencies [[`43e80ce`](https://github.com/softistx/nxgt-janus/commit/43e80cedb75be2b57ff2b0e22393bf762eeb09eb)]:
  - @softistx/janus@0.51.0

## 0.21.0

### Minor Changes

- [#621](https://github.com/softistx/nxgt-janus/pull/621) [`5b5a6f5`](https://github.com/softistx/nxgt-janus/commit/5b5a6f54e256c582d30cd07b31f8c52a1bd340bd) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The invitation fields bound their string arguments: `acceptInvitation`'s `password` at 1024 characters, `code` at 43 (accept and preview), and `scope`, `email`, `name`, `role`, `locale` and `ref` of `issueInvitation` at the core's maxima. A longer one is `BAD_USER_INPUT`, 400, with `extensions.field`, before `authorize`, a hash or a store is asked. Fixes [#615](https://github.com/softistx/nxgt-janus/issues/615)

### Patch Changes

- [#620](https://github.com/softistx/nxgt-janus/pull/620) [`13c2a27`](https://github.com/softistx/nxgt-janus/commit/13c2a277dbcbe5cad01897c6cb353f313f89ede8) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `resendInvitation` and `revokeInvitation` take the same path for a known and an unknown id: `authorize` is asked for both (without `invitation` when the id names none; its answer and any error but a `GraphQLError`, such as a step-up, are ignored there) and an unknown id is `NOT_FOUND`, so a caller cannot tell by timing or by `authorize` side effects whether an id exists. Fixes [#614](https://github.com/softistx/nxgt-janus/issues/614)

- [#619](https://github.com/softistx/nxgt-janus/pull/619) [`8373347`](https://github.com/softistx/nxgt-janus/commit/837334790e493ffae000ed5a2e920e2ac95bd605) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The `invitations` list's `BAD_USER_INPUT` refusals carry `extensions.field` naming the argument (`status`, `role`, `ref`, `limit`), and so do `INVALID_CURSOR` and `CURSOR_FILTER_MISMATCH` (`after`). Fixes [#613](https://github.com/softistx/nxgt-janus/issues/613)

## 0.20.1

### Patch Changes

- Updated dependencies [[`4d06e5e`](https://github.com/softistx/nxgt-janus/commit/4d06e5e12ec15bc59d7e99b4020593f88dd27ffc)]:
  - @softistx/janus@0.50.0

## 0.20.0

### Minor Changes

- [#611](https://github.com/softistx/nxgt-janus/pull/611) [`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `invitations(…, lapsed: JanusInvitationLapsed)` (`EXCLUDE` or `ONLY`) leaves lapsed pending invitations out or keeps only them; `totalCount` follows the same filter and `authorize`'s `page` carries `lapsed`. Needs `@softistx/janus` with the `lapsed` filter. Fixes [#598](https://github.com/softistx/nxgt-janus/issues/598)

### Patch Changes

- Updated dependencies [[`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268)]:
  - @softistx/janus@0.49.0

## 0.19.1

### Patch Changes

- [#609](https://github.com/softistx/nxgt-janus/pull/609) [`743454c`](https://github.com/softistx/nxgt-janus/commit/743454c3875c332bdb132443b1683cbce7b5ae83) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: `CursorFilterMismatchError` in the README's error classes, the `invitations.list` cursor from before the upgrade (refused as `INVALID_CURSOR`), and a shorter statement of how concurrent `invitations.issue` calls end.
- Updated dependencies [[`743454c`](https://github.com/softistx/nxgt-janus/commit/743454c3875c332bdb132443b1683cbce7b5ae83)]:
  - @softistx/janus@0.48.1

## 0.19.0

### Minor Changes

- [#606](https://github.com/softistx/nxgt-janus/pull/606) [`23698d9`](https://github.com/softistx/nxgt-janus/commit/23698d9a6131423a3e9e1b64556dfebc37a91f8d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `JanusInvitationPreview` answers `type`, the user type the invitation is for, so the page an invitee lands on can adapt its wording or flow (staff versus guardian) without a second call. Additive: the core's preview already carried it, and the SDL (both copies) and `PreviewOut` now expose it.

- [#607](https://github.com/softistx/nxgt-janus/pull/607) [`a3e98c3`](https://github.com/softistx/nxgt-janus/commit/a3e98c30aa7aa29900a93169806fd3fc5cde0e34) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `invitationResolvers({ describeScope })` names the organization behind an invitation's scope: `describeScope(scope, ctx)` answers `{ name }` or `null`, and `JanusInvitationPreview.organization` (a nullable `String`) carries the name, so the accept page can say which school or workspace the invitee joins. Nothing is stored in janus. Additive: without the option, `organization` is `null`.

### Patch Changes

- [#605](https://github.com/softistx/nxgt-janus/pull/605) [`9570691`](https://github.com/softistx/nxgt-janus/commit/9570691233cf68b3fb986ae52692b7473f5a4ad7) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `invitations.list`: `nextCursor` now carries a fingerprint of the list it was issued for (scope, status, role, ref and order). Passed back with another filter or order, it is refused with the new `CursorFilterMismatchError` (`CURSOR_FILTER_MISMATCH`, 400) instead of paging through the other list; a cursor that is not one `list` issued stays `INVALID_CURSOR`. The binding is in the core, so every store has it, and stores still receive and return plain ids. `janus-graphql` answers the new error as `BAD_USER_INPUT`; `janus-hono` and `janus-telemetry` know the code. Cursors are opaque: one held from before this release is `INVALID_CURSOR`, so a client restarts its paging after the upgrade.
- Updated dependencies [[`55f2f3f`](https://github.com/softistx/nxgt-janus/commit/55f2f3f2a589cf11b25d6af7275e8cee231ea481), [`9570691`](https://github.com/softistx/nxgt-janus/commit/9570691233cf68b3fb986ae52692b7473f5a4ad7)]:
  - @softistx/janus@0.48.0

## 0.18.0

### Minor Changes

- [#593](https://github.com/softistx/nxgt-janus/pull/593) [`cd45ba9`](https://github.com/softistx/nxgt-janus/commit/cd45ba9459cc28ac207703da7c38f9d710b363c7) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The invitation SDL exposes what the core already stores and counts. `JanusInvitation` answers `ref` (the application's opaque reference, nullable) and `type` (the user type, non-null: an older invitation reads as the first configured type). `issueInvitation` takes optional `ref` and `type`, passed to `invitations.issue` and to `authorize`'s `input` (omitted when not given); a wrong or missing `type` is the core's `INVITATION_INVALID` (`field: 'type'`). `invitations` takes `role`, `ref` and `order` (the new `JanusInvitationOrder` enum, `OLDEST` by default or `NEWEST`), which reach the core's `list` and `authorize`'s `page` (`role`, `ref`, `order: 'asc' | 'desc'`). `JanusInvitationPage` gains `totalCount: Int!`, how many invitations of the scope match `status`, `role` and `ref` whatever the paging, counted with the core's `invitations.count` only when the field is selected. Additive: nothing existing changes. Fixes [#572](https://github.com/softistx/nxgt-janus/issues/572).

## 0.17.0

### Minor Changes

- [#589](https://github.com/softistx/nxgt-janus/pull/589) [`8e176af`](https://github.com/softistx/nxgt-janus/commit/8e176af2be6e5899efeaff59ba049c81187af9d8) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The invitation record says who revoked it and who last resent it. `invitations.revoke({ id, scope, by? })` and `invitations.resend({ id, scope, by? })` take `by`, the actor's user id (optional: existing calls keep working); `Invitation` gains `revokedBy` and `resentBy`, both `null` when not given or never done, and `resentBy` is the last resender (a resend naming nobody resets it to `null`). The `invitation.revoked` and `invitation.resent` events carry `by` when it was given. The `InvitationStore` port gains optional, additive `InvitationRecord.revokedBy` and `resentBy` (and the same keys on `InvitationPatch`); `createMemoryInvitations` and the conformance suite (`invitations.update.actors`) cover them. `@softistx/janus-mongo` stores both fields; documents stored before read as `null`. **Upgrading `@softistx/janus-mongo`: run `syncMongoInvitations` (or `syncAll`) before deploying** — the stored validator is strict (`additionalProperties: false`) and refuses an invitation write that carries the new fields until it runs. `@softistx/janus-drizzle` adds nullable `invitations.revoked_by` and `invitations.resent_by` columns: **a migration is needed if you use invitations** (see the migrations guide, "To 0.19"). **A custom `InvitationStore` must store and answer `revokedBy` and `resentBy`** (the conformance case `invitations.update.actors` checks it). `@softistx/janus-graphql` passes the signed-in user as `by` in `resendInvitation` and `revokeInvitation`, and `JanusInvitation` gains the nullable `revokedBy` and `resentBy`. Fixes [#566](https://github.com/softistx/nxgt-janus/issues/566).

- [#591](https://github.com/softistx/nxgt-janus/pull/591) [`6b2b94c`](https://github.com/softistx/nxgt-janus/commit/6b2b94cc4192b875aac437233d5bba05c2eb066e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - An invitation can be issued by the system, with no inviter. `invitations.issue({ …, invitedBy: null })` stores and answers `invitedBy: null` (a first administrator created from a script has no user to be the inviter); `invitedBy` stays required, so leaving it out is still a type error and `INVITATION_INVALID` (`field: 'invitedBy'`), never a silent system issue. `Invitation.invitedBy`, `InvitationRecord.invitedBy` and the `invitedBy` of the invitation events are now `Id | null`: **code that reads them must handle `null`**, and **a custom `InvitationStore` must store and return `null`** (the conformance case `invitations.insert.system` checks it). `@softistx/janus-mongo` accepts `null` in its collection schema: **run `syncMongoInvitations` (or `syncAll`) before deploying**, or an insert with `invitedBy: null` fails the stored validator. `@softistx/janus-drizzle` drops `NOT NULL` from `invitations.invited_by`: **a migration is needed if you use invitations** (`ALTER TABLE "invitations" ALTER COLUMN "invited_by" DROP NOT NULL`, see the migrations guide, "To 0.19"). `@softistx/janus-graphql` makes `JanusInvitation.invitedBy` nullable (`ID`, was `ID!`); the `issueInvitation` mutation still records the signed-in user. `@softistx/janus-mail`: `mail.invitation(to, { inviter?, … })` takes no `inviter` for such an invitation, and the e-mail names no one: « Vous êtes invité à rejoindre {organization} » / "You are invited to join {organization}", in the subject, the HTML and the text; templates of your own are given `inviter` only when there is one. Fixes [#563](https://github.com/softistx/nxgt-janus/issues/563).

### Patch Changes

- [#588](https://github.com/softistx/nxgt-janus/pull/588) [`37df454`](https://github.com/softistx/nxgt-janus/commit/37df454839b3ffb2c35a26e32189720ade4be775) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `invitations.get({ id, scope })` reads one invitation by id: the same `Invitation` as `list` (with `ref`), or `null` when it is unknown or absent from that scope. One store read through the existing `InvitationStore.findInvitation`, so no store changes: a store outage throws, it is never `null`. `@softistx/janus-graphql` resend and revoke read the stored invitation with `get` instead of paging the scope's list. The conformance case `invitations.get` checks `findInvitation`'s scope and absence. Fixes [#577](https://github.com/softistx/nxgt-janus/issues/577).

- The SDL's `needsPassword` description now says it is also `false` for a user type with no password (`graphqls` regenerated). The SDL still issues only single-type configurations until the `type` argument lands ([#572](https://github.com/softistx/nxgt-janus/issues/572)).
- Updated dependencies [[`37df454`](https://github.com/softistx/nxgt-janus/commit/37df454839b3ffb2c35a26e32189720ade4be775), [`2bf2fcb`](https://github.com/softistx/nxgt-janus/commit/2bf2fcbd557caab29ccc716b0efc295e7901a915), [`8e176af`](https://github.com/softistx/nxgt-janus/commit/8e176af2be6e5899efeaff59ba049c81187af9d8), [`6b2b94c`](https://github.com/softistx/nxgt-janus/commit/6b2b94cc4192b875aac437233d5bba05c2eb066e)]:
  - @softistx/janus@0.47.0

## 0.16.1

### Patch Changes

- Updated dependencies [[`fd9bd79`](https://github.com/softistx/nxgt-janus/commit/fd9bd79b0ae1e640d5141bc57e46d57faaea995d)]:
  - @softistx/janus@0.46.0

## 0.16.0

### Minor Changes

- [#573](https://github.com/softistx/nxgt-janus/pull/573) [`0751032`](https://github.com/softistx/nxgt-janus/commit/0751032b5649e954be574faa3433966aad4e2869) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `invitationResolvers`' `authorize(action, subject, ctx)` now also gets what the call is about in `subject`: `input` for `issue` (scope, email, name, role, locale), `invitation` for `resend` and `revoke` (the stored invitation, read before authorizing; an id that names none in the scope is `NOT_FOUND` without calling `authorize`) and `page` for `list` (status, limit, after). Additive: a guard that ignores them keeps working. The `InvitationSubject` type is exported. Fixes [#571](https://github.com/softistx/nxgt-janus/issues/571).

## 0.15.1

### Patch Changes

- [#582](https://github.com/softistx/nxgt-janus/pull/582) [`61fea02`](https://github.com/softistx/nxgt-janus/commit/61fea02ea3be04ac9c163ff5d11a27b1f95fb629) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `invitations.beforeAccept`: a hook that runs when a code names a pending invitation, before anything is written, and can refuse by returning `false`. `accept` then throws `INVITATION_REFUSED` (403, `InvitationRefusedError`) and the invitation stays pending.
  
  An exhaustive switch over `JanusErrorCode` must handle the new `INVITATION_REFUSED` code (`@softistx/janus-telemetry` counts it as a refusal; `@softistx/janus-graphql` documents it on `acceptInvitation`).
- Updated dependencies [[`61fea02`](https://github.com/softistx/nxgt-janus/commit/61fea02ea3be04ac9c163ff5d11a27b1f95fb629), [`97b157d`](https://github.com/softistx/nxgt-janus/commit/97b157d6f6971da03bfb65c4b80bc9668f7eec51)]:
  - @softistx/janus@0.45.0

## 0.15.0

### Minor Changes

- [#550](https://github.com/softistx/nxgt-janus/pull/550) [`a5a4799`](https://github.com/softistx/nxgt-janus/commit/a5a4799091c2709533e62bde78b60fd2337434aa) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Invitations over GraphQL: the opt-in SDL `janusInvitationTypeDefs` (also `graphql/janus-invitations.graphqls`) and `invitationResolvers({ auth, authorize, sendInvitation?, answerCode?, answerToken?, device?, inviterType? })` — `invitations`, `issueInvitation`, `resendInvitation`, `revokeInvitation`, `invitationPreview` and `acceptInvitation`. `authorize` is required and the only guard (`false` answers `NOT_FOUND`); the code goes through `sendInvitation`, or is answered with `answerCode`, and every such response is `no-store`. A new invitee's accept sets the session cookie. Needs `@softistx/janus` with `invitations`. Fixes [#547](https://github.com/softistx/nxgt-janus/issues/547).

## 0.14.4

### Patch Changes

- [#545](https://github.com/softistx/nxgt-janus/pull/545) [`b035fc4`](https://github.com/softistx/nxgt-janus/commit/b035fc40c824bb4c7b30ced4424bd5d7e8c731a0) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `janusMaskError()` without a `fallback` now masks like Yoga's own `maskError`: an error thrown in the context factory answers HTTP 500 again (not 200), `extensions.http` is kept, `isDev` shows the original error, and nested `GraphQLError` chains are kept. Passing Yoga's `maskError` as `fallback` is no longer needed ([#540](https://github.com/softistx/nxgt-janus/issues/540)).

## 0.14.3

### Patch Changes

- [#538](https://github.com/softistx/nxgt-janus/pull/538) [`5fefe1b`](https://github.com/softistx/nxgt-janus/commit/5fefe1b7317a825c0f5c08676087cd5bdc1ef8ed) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Security fix: a response that answers a single-use challenge or flow is no longer cacheable. `socialSignInStart` and `linkSocial` (`flow`), a `SocialSecondFactor` answer and `passkeyRegistrationOptions` and `requestStepUp` (`challenge`) now send `Cache-Control: no-store` (through `useJanus()`'s `onResponse`, over HTTP). `secondFactorChallengeOut(result, request?)` takes the request and does the same for your own sign-in's `JanusSecondFactorChallenge`: pass `ctx.request`.

## 0.14.2

### Patch Changes

- [#535](https://github.com/softistx/nxgt-janus/pull/535) [`4585935`](https://github.com/softistx/nxgt-janus/commit/45859353773836af296a436751c1f9b9434e9399) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Security fix: a response that answers a session token is no longer cacheable. `passkeyResolvers` and `socialResolvers` with `answerToken: true` now send `Cache-Control: no-store` on the sign-in that answers `token`, as `secondFactorResolvers` already did (through `useJanus()`'s `onResponse`, over HTTP). Cookie-only answers are unchanged.

## 0.14.1

### Patch Changes

- [#532](https://github.com/softistx/nxgt-janus/pull/532) [`fc9a1c3`](https://github.com/softistx/nxgt-janus/commit/fc9a1c3ded7649c223b5deb8c1cb75d9b4a75639) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Internal: the passkey, social and second-factor resolvers share one copy of `requestOf`, `apiOf` and the sign-in answer. No API change; every error message is as it was.

## 0.14.0

### Minor Changes

- [#519](https://github.com/softistx/nxgt-janus/pull/519) [`4eccbc2`](https://github.com/softistx/nxgt-janus/commit/4eccbc212435e02aaeca59f2eacab99bb0e5c83a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add an opt-in TOTP second-factor schema: `janusSecondFactorTypeDefs` (also `graphql/janus-second-factor.graphqls`) and `secondFactorResolvers({ auth, type?, answerToken?, device?, freshWithin?, guard?, sendStepUpCode? })` cover the sign-in challenge, `confirmSecondFactor`, `recoverSecondFactor`, enroll, activate, `regenerateRecoveryCodes`, `disableSecondFactor`, `secondFactor`, `requestStepUp`, `confirmStepUp` and `sessionConfirmedUntil`, with `secondFactorViewerFields` for your own `Viewer` and `secondFactorChallengeOut` for your sign-in. The freshness window, the guard before each write and the step-up mail are options and hooks, not defaults.

### Patch Changes

- Updated dependencies [[`fd7e81e`](https://github.com/softistx/nxgt-janus/commit/fd7e81e365752293e303f72db0501c0d56b3a9a6), [`c4a0c2d`](https://github.com/softistx/nxgt-janus/commit/c4a0c2dd3182a0e703ec8b191eb9f682b3b1f7af)]:
  - @softistx/janus@0.44.0

## 0.13.1

### Patch Changes

- [#487](https://github.com/softistx/nxgt-janus/pull/487) [`226ea08`](https://github.com/softistx/nxgt-janus/commit/226ea08337a823386492a6f7d9f3fab209d6176d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `janus({ invitations })` adds `auth.invitations`: `issue`, `resend`, `revoke`, `list` and `preview`. The block takes the store (`createMemoryInvitations()`), `type` (required with several user types), `lifetime` (`'7d'`), `maxPending`, `create`, `onAccepted` (read by `accept`, which follows) and `events`. `issue` answers `{ invitation, code }` once, a 32-byte code of which only the sha256 is stored. Issuing again for an address that has a pending invitation, lapsed or not, revokes it and makes a new one. `resend` gives a pending invitation a new code and lifetime; `revoke` takes it back; `list` pages one scope's invitations oldest first; `preview` reads the invitation a code names without spending it, narrowed to an `InvitationPreview` (`id`, `scope`, `email`, `name`, `role`, `locale`, `expiresAt`, and `needsPassword`, so the page can show its password field before it calls `accept`) since it is unauthenticated. `resend` of a lapsed invitation takes a place like an `issue`, so with `maxPending` set it is refused with `INVITATION_LIMIT` when the scope is full.
  
  Three new refusals: `INVITATION_INVALID` (400, `field`), `INVITATION_LIMIT` (409, `maxActive`) and `INVITATION_NOT_PENDING` (409), with `InvitationInvalidError`, `InvitationLimitError` and `InvitationNotPendingError`; an exhaustive switch over `JanusErrorCode` must handle them. `JanusError['field']` also names `scope`, `email`, `role`, `locale`, `invitedBy` and `code`. The events (`invitation.issued`, `invitation.resent`, `invitation.revoked`) go to the block's own listener and never carry the address or the code. `assertInvitationStore` checks a store's shape, as `assertApiKeyStore` does. `invitations` is a reserved user type name.
  
  `@softistx/janus-telemetry` classifies the new codes as refusals. `@softistx/janus-hono` and `@softistx/janus-graphql` carry `maxActive` on `INVITATION_LIMIT` and `field` on `INVITATION_INVALID`.
- Updated dependencies [[`029d3d4`](https://github.com/softistx/nxgt-janus/commit/029d3d4848a603f43afedc3321c25557dcdecd04), [`226ea08`](https://github.com/softistx/nxgt-janus/commit/226ea08337a823386492a6f7d9f3fab209d6176d), [`a6ab575`](https://github.com/softistx/nxgt-janus/commit/a6ab5752b373b1f2b300b0142f5161ceaa1fadd6)]:
  - @softistx/janus@0.43.0

## 0.13.0

### Minor Changes

- [#439](https://github.com/softistx/nxgt-janus/pull/439) [`4ca0d0c`](https://github.com/softistx/nxgt-janus/commit/4ca0d0cd691b773c7b8256d73aaafc3d5930fc79) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add the opt-in passkey fields: `janusPasskeyTypeDefs` (also `graphql/janus-passkeys.graphqls`) and `passkeyResolvers({ auth, type?, answerToken?, device? })`. Queries `passkeys` and `passkeyRegistrationOptions`; mutations `registerPasskey`, `renamePasskey`, `removePasskey` and `confirmSecondFactorPasskey`, which finishes a sign-in's second factor with a passkey and sets the session cookie (or answers `token` with `answerToken`; `device` tracks the device). WebAuthn options, responses and assertions travel as JSON strings; a text that is not JSON is `BAD_USER_INPUT`, 400, before anything is spent. `PASSKEY_INVALID` now carries its `field` and `PASSKEY_LIMIT` its `maxActive` in `extensions`. The social SDL's `SocialSecondFactor` gains, additively, `methods` and `passkeyOptions`. New types `PasskeyAuth`, `PasskeyResolvers`, `PasskeyResolversOptions` and `PasskeyTypeApi`.

### Patch Changes

- Updated dependencies [[`519f5a7`](https://github.com/softistx/nxgt-janus/commit/519f5a74d99604830a7b7b5a8c5f596f50ee3946), [`79654ce`](https://github.com/softistx/nxgt-janus/commit/79654ce888d6ce6974d078055c69b476550d1753), [`a1d3caf`](https://github.com/softistx/nxgt-janus/commit/a1d3caf90f182772792e0a0450739beaf68db5d0), [`f61b81a`](https://github.com/softistx/nxgt-janus/commit/f61b81aa10d32c0a5667b75757249338a2a68183)]:
  - @softistx/janus@0.42.0

## 0.12.1

### Patch Changes

- [#414](https://github.com/softistx/nxgt-janus/pull/414) [`2c7cd4b`](https://github.com/softistx/nxgt-janus/commit/2c7cd4bda7b6450788edfe63b40adc22992eeaf9) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `deviceOf` and `sendDevice` call the device cookie `@softistx/janus` now exports, with the same cookie and API; the peer range on `@softistx/janus` rises to the release that exports it. `sendDevice` throws a `RangeError` when the device cookie's `maxAge` is `NaN`, infinite, negative, or above 34560000 (400 days), where it used to write the value given. It also gains Hono's guards and throws a `TypeError` for an invalid cookie name, a `__Secure-` name without `secure`, a `__Host-` name without `secure`, with a `path` other than `/` or with a `domain`, and a `;`, CR or LF in `domain`, `path` or `sameSite`.
- Updated dependencies [[`2c7cd4b`](https://github.com/softistx/nxgt-janus/commit/2c7cd4bda7b6450788edfe63b40adc22992eeaf9)]:
  - @softistx/janus@0.41.0

## 0.12.0

### Minor Changes

- [#412](https://github.com/softistx/nxgt-janus/pull/412) [`5e29d93`](https://github.com/softistx/nxgt-janus/commit/5e29d93be8433960e515ae533d2e612ddfcda19f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Adds `deviceOf(request, options?)`, `sendDevice(request, deviceToken, options?)`, `DEVICE_COOKIE` and `DeviceCookieOptions`: a sign-in mutation reads the device cookie and sets it on the response through `useJanus()`, with the names, defaults and options of `@softistx/janus-hono`. They set the cookie over HTTP through Yoga only, as `useJanus()` does: nothing is sent over graphql-ws (they throw over graphql-ws).

## 0.11.2

### Patch Changes

- [#404](https://github.com/softistx/nxgt-janus/pull/404) [`a43bd41`](https://github.com/softistx/nxgt-janus/commit/a43bd41a3aa89906aba46b01ae46fa0a80f4052b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `janusGraphQLError()` carries `retryAfter` (and the `Retry-After` header) on a `CODE_INVALID` refused by the per-user app-code window, beside `attemptsLeft`.
- Updated dependencies [[`4ad42ff`](https://github.com/softistx/nxgt-janus/commit/4ad42ffdc21b84b0a27254eef8d3e07ce0ef3233)]:
  - @softistx/janus@0.40.0

## 0.11.1

### Patch Changes

- [#394](https://github.com/softistx/nxgt-janus/pull/394) [`f28f648`](https://github.com/softistx/nxgt-janus/commit/f28f64853b63e936e1c33e9b515fd9bcad793dab) Thanks [@SteveGT96](https://github.com/SteveGT96)! - GitHub Packages drops `peerDependenciesMeta`, so Bun installs the optional peers as required; document the `bun install --omit=peer` workaround. Fixes [#389](https://github.com/softistx/nxgt-janus/issues/389).
- Updated dependencies [[`a123440`](https://github.com/softistx/nxgt-janus/commit/a123440b05f742b3ac56dbc20c07a8f62cef8a1f)]:
  - @softistx/janus@0.39.0

## 0.11.0

### Minor Changes

- [#384](https://github.com/softistx/nxgt-janus/pull/384) [`90b007e`](https://github.com/softistx/nxgt-janus/commit/90b007eb34d3703ec0caf1312857bb72cabd5e2f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `socialResolvers({ auth, answerToken: true })` answers the session token in the new `SocialSignedIn.token` field and sets no session cookie, for a backend-for-frontend that keeps the token in its own cookie and forwards it as `Authorization: Bearer`. Off by default: the cookie is set as before and `token` is `null`.

### Patch Changes

- [#384](https://github.com/softistx/nxgt-janus/pull/384) [`bc217b5`](https://github.com/softistx/nxgt-janus/commit/bc217b58b10f10df63a2a757ae2ceddbb2f4d1fd) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs and types tests name the `@softistx/*` packages (mongo, redis, drizzle, telemetry, mail and its transports) in place of the `@nxgt/*` ones they moved from. No code change.
- Updated dependencies [[`bc217b5`](https://github.com/softistx/nxgt-janus/commit/bc217b58b10f10df63a2a757ae2ceddbb2f4d1fd)]:
  - @softistx/janus@0.38.1

## 0.10.0

### Minor Changes

- [#375](https://github.com/softistx/nxgt-janus/pull/375) [`8f0bb51`](https://github.com/softistx/nxgt-janus/commit/8f0bb51b1a04aebf0a462c994779001bd46df76d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add the opt-in social sign-in SDL: `janusSocialTypeDefs` (`graphql/janus-social.graphqls`) and `socialResolvers({ auth, type? })`, with `socialSignInStart` (answers `{ url, flow, expiresAt }`; the BFF keeps `flow` in its own cookie), `socialSignInComplete(callbackUrl, flow)` (a `SocialSignInResult` union; a sign-in sets the session cookie through `useJanus()`'s `onResponse`), `linkSocial` and `unlinkSocial` (`@authenticated @fresh`) and a `socialLinks` query. A refusal of a social flow carries `returnTo` and `flowSpent` in its `extensions`; `PROVIDER_ERROR` is 502.

### Patch Changes

- [#372](https://github.com/softistx/nxgt-janus/pull/372) [`e6431dc`](https://github.com/softistx/nxgt-janus/commit/e6431dc3ac7a161db229badedefb984047fb3944) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Answer the new 502 status (`PROVIDER_ERROR`) with a fixed "Bad gateway" message, so the exhaustive status switch keeps compiling. The social fields follow.
- Updated dependencies [[`e6431dc`](https://github.com/softistx/nxgt-janus/commit/e6431dc3ac7a161db229badedefb984047fb3944), [`30d0805`](https://github.com/softistx/nxgt-janus/commit/30d080504ba4248849ec5c1e0096625db7a04459)]:
  - @softistx/janus@0.38.0

## 0.9.0

### Minor Changes

- [#367](https://github.com/softistx/nxgt-janus/pull/367) [`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Renamed from its @nxgt/ name; published to GitHub Packages (private).

### Patch Changes

- Updated dependencies [[`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c)]:
  - @softistx/janus@0.37.0

## 0.8.0

### Minor Changes

- [#308](https://github.com/softistx/nxgt-janus/pull/308) [`f2995f0`](https://github.com/softistx/nxgt-janus/commit/f2995f0140073370e1cab293fb7d883d54255b74) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept API keys in the GraphQL context: `useJanus({ apiKey: true })` forwards `apiKey: true` to `auth.authenticate`, and `ctx.janus` gains `principal()` (a session or key `Principal`, narrow on `via`) and `apiKey()`. `user()` is the key's user, so `@authenticated` and `@permission` hold for a key; `session()` is `null` for one. `@fresh` and `requireFresh()` refuse a key with `STEP_UP_REQUIRED`. A refusal also carries `maxActive` (`API_KEY_LIMIT`) and `field` (`API_KEY_INVALID`) in its extensions. Off by default: without the option a key is anonymous and the context is unchanged. `JanusContext`, `JanusOnContext` and `JanusOptions` take a trailing `ApiKey` boolean (default `false`). Needs `@nxgt/janus` with API keys. HTTP only: `janusConnection()` (graphql-ws) still accepts a session only.

### Patch Changes

- Updated dependencies [[`f66234a`](https://github.com/softistx/nxgt-janus/commit/f66234a6d91a61d5fc08150d9b2fa24bc210885a), [`435a5ba`](https://github.com/softistx/nxgt-janus/commit/435a5ba6e076ccd9889f8480b67d40a192860b30), [`dc9854b`](https://github.com/softistx/nxgt-janus/commit/dc9854b70d3eb8277ccae5f7888261e521619bb5), [`1eea0ed`](https://github.com/softistx/nxgt-janus/commit/1eea0edf2f8234de7953db37c3f83a97ce101671)]:
  - @nxgt/janus@0.36.0

## 0.7.6

### Patch Changes

- Updated dependencies [[`c4f25d3`](https://github.com/softistx/nxgt-janus/commit/c4f25d32bbf0687d948682d5d30dcbb4f22a1221)]:
  - @nxgt/janus@0.35.0

## 0.7.5

### Patch Changes

- Updated dependencies [[`9981a1a`](https://github.com/softistx/nxgt-janus/commit/9981a1a52af54eb5ac9e09d88367bccba7a7e118)]:
  - @nxgt/janus@0.34.0

## 0.7.4

### Patch Changes

- Updated dependencies [[`082162c`](https://github.com/softistx/nxgt-janus/commit/082162c2446a5930db18696b5c9e5183a3749846)]:
  - @nxgt/janus@0.33.0

## 0.7.3

### Patch Changes

- Updated dependencies [[`37f7928`](https://github.com/softistx/nxgt-janus/commit/37f79283a83abdd483e2e8b23e6211d1c3a17d6b)]:
  - @nxgt/janus@0.32.0

## 0.7.2

### Patch Changes

- Updated dependencies [[`4399268`](https://github.com/softistx/nxgt-janus/commit/43992681462f21aa54f26016e68dd955cbefe06e)]:
  - @nxgt/janus@0.31.0

## 0.7.1

### Patch Changes

- Updated dependencies [[`689e0ce`](https://github.com/softistx/nxgt-janus/commit/689e0ce3ab57d3dfc3a9e0f08dd6aad8ebdf44f6)]:
  - @nxgt/janus@0.30.0

## 0.7.0

### Minor Changes

- [#259](https://github.com/softistx/nxgt-janus/pull/259) [`355e65d`](https://github.com/softistx/nxgt-janus/commit/355e65d01718ce4a62c36ee53bfa109359213e42) Thanks [@SteveGT96](https://github.com/SteveGT96)! - An opt-in avatar surface: `janusAvatarTypeDefs` (also `graphql/janus-avatar.graphqls`), `type JanusAvatar { id: ID!, updatedAt: String!, url(size: Int!): String! }`, with `toJanusAvatar(user)` for the parent of an `avatar: JanusAvatar` field of your own types and `avatarResolvers({ url })` for its fields. `url` builds the path of your own authenticated route — never a public URL — and `updatedAt` is an ISO-8601 string, so no scalar is needed. A `size` below 1 is refused `BAD_USER_INPUT`, 400. Needs `@nxgt/janus` 0.29.0 for `user.avatar`. Nothing changes for a server that does not import them.

### Patch Changes

- Updated dependencies [[`a88acf0`](https://github.com/softistx/nxgt-janus/commit/a88acf0f4e364f413a2b3ad0ae1d11494ffb0241), [`a953d84`](https://github.com/softistx/nxgt-janus/commit/a953d845ff61140be80af7fd3eb805876f1e1b38)]:
  - @nxgt/janus@0.29.0

## 0.6.11

### Patch Changes

- Updated dependencies [[`ba8ac81`](https://github.com/softistx/nxgt-janus/commit/ba8ac81c6f8149b0063541172c994ed5e5990b91)]:
  - @nxgt/janus@0.28.0

## 0.6.10

### Patch Changes

- Updated dependencies [[`9783db4`](https://github.com/softistx/nxgt-janus/commit/9783db4f9f68585f45821ce7013aa65d4c4ab5dc)]:
  - @nxgt/janus@0.27.0

## 0.6.9

### Patch Changes

- Updated dependencies [[`1795b95`](https://github.com/softistx/nxgt-janus/commit/1795b952cc3070c72034ca8aedb7457c45888fde)]:
  - @nxgt/janus@0.26.0

## 0.6.8

### Patch Changes

- Updated dependencies [[`edabeb3`](https://github.com/softistx/nxgt-janus/commit/edabeb310e1e944c0f555979d5f119302f35618b)]:
  - @nxgt/janus@0.25.0

## 0.6.7

### Patch Changes

- Updated dependencies [[`7e3bfc8`](https://github.com/softistx/nxgt-janus/commit/7e3bfc837dc8586a41f7630dc98fd48ee199622f), [`04f378c`](https://github.com/softistx/nxgt-janus/commit/04f378c37a55d6b6c9609aab4394e749c6950be2), [`311c80d`](https://github.com/softistx/nxgt-janus/commit/311c80db5875e9e878dfff946b71deac6bf58b16)]:
  - @nxgt/janus@0.24.0

## 0.6.6

### Patch Changes

- Updated dependencies [[`349664c`](https://github.com/softistx/nxgt-janus/commit/349664c16b994a4957ad2e37580b67fd0f2cb22d), [`edbd4f3`](https://github.com/softistx/nxgt-janus/commit/edbd4f3b5a2faed9e2ee8a59ead8910b4b9031ff)]:
  - @nxgt/janus@0.23.0

## 0.6.5

### Patch Changes

- [#211](https://github.com/softistx/nxgt-janus/pull/211) [`01867bc`](https://github.com/softistx/nxgt-janus/commit/01867bc438ec82cdcf867ab755a2af72874346bc) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept TypeScript 7 as well as 6: the `typescript` peer is `^6.0.3 || ^7.0.0`. The packages use TypeScript for its type-level API only, and the type tests, including every compile-time refusal, pass under 7.0.2.
- Updated dependencies [[`01867bc`](https://github.com/softistx/nxgt-janus/commit/01867bc438ec82cdcf867ab755a2af72874346bc)]:
  - @nxgt/janus@0.22.1

## 0.6.4

### Patch Changes

- Updated dependencies [[`8d9256d`](https://github.com/softistx/nxgt-janus/commit/8d9256dc52bf0c4dd5d489cad37c469cdd7ba812)]:
  - @nxgt/janus@0.22.0

## 0.6.3

### Patch Changes

- Updated dependencies [[`d450195`](https://github.com/softistx/nxgt-janus/commit/d450195141da06ffb138dd74159ee2865bdd7369)]:
  - @nxgt/janus@0.21.0

## 0.6.2

### Patch Changes

- [#204](https://github.com/softistx/nxgt-janus/pull/204) [`e064597`](https://github.com/softistx/nxgt-janus/commit/e0645973a37b64ddd47aa4540fd195172888f9b6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **E-mail requests in two steps: `prepare`, then `send()`.** `magicLink.prepare(email)`, `signInCode.prepare(email)` and `resetPassword.prepare(email)` validate the input as `request` does, normalise the address and count it against the mail throttle — `MailThrottledError` (`MAIL_THROTTLED`, `retryAfter`) past the limit — and **look nobody up**: the same store calls for any address, none with `mail: { throttle: false }`. `send()` on the answer does the rest of `request` — the lookup, the token issued, the earlier ones spent — and answers what `request` answers, `null` for nobody, **without counting again**. It runs once: a second call, or one after a `send()` that failed, is a `TypeError` (`magicLink.prepare(…).send: already called — a prepared request sends once; call magicLink.prepare again for another`), so each `prepare` permits exactly one issue and nothing a caller passes skips the count. An application that runs `request` in the background, so its time does not tell an account from nobody, can now answer `MAIL_THROTTLED` in the visitor's request and send in the background.
  
  `@nxgt/janus`: `signInCode.prepare` also answers the `challenge`, minted before the lookup, so the visitor's cookie is set whoever holds the address and no decoy is needed; `send()` issues the code under it. New types `PreparedRequest<Issued>` (`{ send() }`, for a link and a reset) and `PreparedCode<U>` (`{ challenge, send() }`). `request(email)` is unchanged; it is now `prepare`, then `send()`. `verifyEmail.send` and `stepUp.request` have no `prepare`: they are counted per user, for a user the application already holds, so their time tells nothing about who has an account. Five new compile-time refusals (160 in all).
  
  `@nxgt/janus-telemetry`: `prepare` is traced like any flow and writes `janus.mail.throttled` (`janus.mail.flow: magicLink.prepare`) past its limit; the `send()` of what it answers is traced as `janus.<type>.magicLink.prepare.send` and writes `janus.magicLink.sent` or `janus.signInCode.sent`, as `request` does. Needs `@nxgt/janus` 0.20 for the new flows.
  
  `@nxgt/janus-hono` and `@nxgt/janus-graphql`: docs only — the routes guide's code, link and reset routes, and the errors guide's mutation, use `prepare` in the request and `send()` after the answer.
- Updated dependencies [[`e064597`](https://github.com/softistx/nxgt-janus/commit/e0645973a37b64ddd47aa4540fd195172888f9b6), [`9629708`](https://github.com/softistx/nxgt-janus/commit/962970815238b4e6684256c9e891b2e662d76b68)]:
  - @nxgt/janus@0.20.0

## 0.6.1

### Patch Changes

- Updated dependencies [[`3a4ecaa`](https://github.com/softistx/nxgt-janus/commit/3a4ecaada09a5063c9c803bab383f9c8d2fcb5e3)]:
  - @nxgt/janus@0.19.0

## 0.6.0

### Minor Changes

- [#198](https://github.com/softistx/nxgt-janus/pull/198) [`62a838f`](https://github.com/softistx/nxgt-janus/commit/62a838fe2bbb25743c556c80e7c3bd4bc8a49232) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Behaviour change — the requests that hand out something to e-mail are now throttled, on by default.** Past five requests of one flow in a 10-minute window, `magicLink.request`, `signInCode.request` and `resetPassword.request` — counted **per address**, normalised, whatever the user type — and `verifyEmail.send` and a `stepUp.request` that e-mails a code — counted **per user** — throw `MailThrottledError`, code `MAIL_THROTTLED` (`statusOf` → 429), with `retryAfter`, the seconds until the next window, and **issue nothing**: no token, code or challenge is minted, and **nothing is spent — the last link or code sent still works**, whoever asked for it, so somebody asking for an address in a loop cannot lock its owner out: the owner's last e-mail confirms. The default window, `'10m'`, is no longer than the shortest default token lifetime (`signInCode` and `stepUp`), so under the default lifetimes the last one sent outlives the refusal; a window longer than a lifetime you set leaves a gap. Each flow counts on its own. An address nobody holds is counted before anything is looked up and refused alike past the limit — under it, it still answers `null` — so being throttled never tells who has an account. A step-up confirmed with the app sends nothing and is not counted. Nothing locks: the next window answers again. The message is `<call>: too many e-mails asked for this address — the last one sent still works; use it, or wait for the next window` (or `… for this user — …`): tell the visitor to use the last e-mail they received. One client asking for many addresses is not counted — janus never sees an IP — so keep a per-client ceiling of your own: `@nxgt/redis` 0.5.0 and later has `defineRateLimit` and `bindRateLimit`, whose `enforce()` throws `GuardError` `RATE_LIMITED` with a `retryAfter` in milliseconds. `janus({ mail: { throttle: { attempts, window } } })` changes the limit, and **`mail: { throttle: false }` turns it off** — a test suite that makes more than five of one request for one address or user over a `fixedClock` needs one or the other. The counts live in the tokens store as `secondFactor` tokens named by a keyed hash of the flow and the address or user — no change for adapters; a flushed or evicting Redis forgets them, and on PostgreSQL they add a row per flow, address and window to the lapsed tokens to delete on a schedule. **A tokens store that cannot count now fails those requests with `STORE_FAILED`** (fail closed), and issues nothing. `JanusErrorCode` gains `MAIL_THROTTLED` and `JanusErrorStatus` gains `429`: a `switch` over either that is exhaustive stops compiling until it handles them. New exports: `MailThrottledError`, `MailConfig`, `MailThrottleConfig`. Five new compile-time refusals (152 in all). `@nxgt/janus-hono`: `bodyOf()` answers `{ code: 'MAIL_THROTTLED', retryAfter }` and `janusErrors()` answers 429 with a `Retry-After` header. `@nxgt/janus-graphql`: `janusGraphQLError()` answers status 429, the message `Too many requests, retry later`, `retryAfter` in `extensions` and a `Retry-After` header in `extensions.http.headers`. `@nxgt/janus-telemetry`: `MAIL_THROTTLED` is a refusal, so its span stays `ok`, and a throttled request writes a `janus.mail.throttled` warning with `janus.mail.flow` and `janus.mail.retryAfter` — never the address.

### Patch Changes

- Updated dependencies [[`62a838f`](https://github.com/softistx/nxgt-janus/commit/62a838fe2bbb25743c556c80e7c3bd4bc8a49232), [`9fd9e98`](https://github.com/softistx/nxgt-janus/commit/9fd9e987226994c551ae49b27277f52eba605f03)]:
  - @nxgt/janus@0.18.0

## 0.5.3

### Patch Changes

- [#181](https://github.com/softistx/nxgt-janus/pull/181) [`c0a91ca`](https://github.com/softistx/nxgt-janus/commit/c0a91ca63f7baf8285bc6a73f8cad50410531070) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the context guide shows a sign-in mutation passing janus 0.17's `device` from the request's cookie and setting the answer's `deviceToken` back.
- Updated dependencies [[`c0a91ca`](https://github.com/softistx/nxgt-janus/commit/c0a91ca63f7baf8285bc6a73f8cad50410531070)]:
  - @nxgt/janus@0.17.0

## 0.5.2

### Patch Changes

- Updated dependencies [[`530e301`](https://github.com/softistx/nxgt-janus/commit/530e301eaf523af0b4f1d637e1990564bde70489), [`fba19d4`](https://github.com/softistx/nxgt-janus/commit/fba19d47836fb4dfbe11df7e5a184284082ac061), [`819c954`](https://github.com/softistx/nxgt-janus/commit/819c95494bdefe372284ef25a630c3f601d7765a)]:
  - @nxgt/janus@0.16.0

## 0.5.1

### Patch Changes

- Updated dependencies [[`c69356d`](https://github.com/softistx/nxgt-janus/commit/c69356da514446558f728ac45981aaecef88be1d), [`3468e6b`](https://github.com/softistx/nxgt-janus/commit/3468e6b1e010e2e50cb0e2e0cf299f469aadf906)]:
  - @nxgt/janus@0.15.0

## 0.5.0

### Minor Changes

- [#169](https://github.com/softistx/nxgt-janus/pull/169) [`b3c2487`](https://github.com/softistx/nxgt-janus/commit/b3c248732df07bac2d5ca4e8d218092b491b7b10) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Behaviour change — `signIn` now throttles password guessing, on by default.** Past ten passwords tried at one login in a 15-minute window, `signIn` answers `CREDENTIALS_INVALID` with `reason: 'throttled'` and `retryAfter` — the seconds until the next window — **even for the right password**, until the window ends. Nothing locks: the next window signs in. A login nobody holds is counted as a registered one is, so the throttle does not reveal which logins exist; a password sign-in that opens a session starts the login's count again — with a second factor active, only its code or a recovery code does, so the password alone buys no more than ten challenges per window; the count is taken before anything is compared, so of twenty passwords tried at once exactly ten are. `janus({ signIn: { throttle: { attempts, window } } })` changes the limit, and **`signIn: { throttle: false }` turns it off** — a test suite that tries more than ten wrong passwords at one login over a `fixedClock` needs one or the other. The counts live in the tokens store as `secondFactor` tokens named by a keyed hash of the login — no change for adapters, and a flushed or evicting Redis forgets them. **On PostgreSQL, lapsed tokens are never collected**: every login tried, registered or not, adds a row per window, so schedule `delete from tokens where expires_at < now() - interval '1 hour'` (schema-qualified if your tables have their own schema). Somebody who knows a login can keep its password sign-in shut by trying ten passwords every window; a sign-in code, when wired, still opens it. **A tokens store that cannot count now fails every password sign-in with `STORE_FAILED`** (fail closed), where before `signIn` read no token. `JanusError` gains `retryAfter`, and `CredentialRefusal` gains `'throttled'`: a `switch` over it that is exhaustive stops compiling until it handles it. Six new compile-time refusals (137 in all). This corrects 0.13.0's note that nothing counts failed passwords: `signIn` now counts them per login, and the passwords guide says so; a limiter per client is still yours. `@nxgt/janus-hono`: `bodyOf()` answers a throttled refusal `{ code, retryAfter }` and `janusErrors()` adds a `Retry-After` header. `@nxgt/janus-graphql`: `janusGraphQLError()` puts `retryAfter` in `extensions` and a `Retry-After` header in `extensions.http.headers`. `@nxgt/janus-telemetry`: a throttled sign-in is a `janus.signIn.throttled` warning with `janus.signIn.retryAfter`, instead of `janus.signIn.refused`.

### Patch Changes

- Updated dependencies [[`f171ae3`](https://github.com/softistx/nxgt-janus/commit/f171ae3abed8780e9cf61999daf48a3d2cd192ef), [`b3c2487`](https://github.com/softistx/nxgt-janus/commit/b3c248732df07bac2d5ca4e8d218092b491b7b10)]:
  - @nxgt/janus@0.14.0

## 0.4.0

### Minor Changes

- [#165](https://github.com/softistx/nxgt-janus/pull/165) [`1615f7c`](https://github.com/softistx/nxgt-janus/commit/1615f7c221472fb7be3b3d4dabf4b65d65f70fdf) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The renewed session cookie, and `report` for every outage. Under GraphQL Yoga, `useJanus()` now sends a session `authenticate` renewed in passing back as `Set-Cookie` on the response (Yoga's `onResponse`), so a browser keeps the new expiry and a GraphQL-only application no longer signs out an active user at the expiry written at sign-in. As `@nxgt/janus-hono`'s `session()` does, it is sent only to a request that presented the token as the session cookie — never to `Authorization: Bearer` or `X-Session-Token` — only when a field asked `user()` or `session()`, and never over a session cookie the response already sets; an operation over graphql-ws has no response to carry it. `Auth` takes `cookie` as optional: a wrapper of your own passes `cookie: auth.cookie` on. `janusMaskError({ report, fallback })` calls `report` once with every `JanusError` answered 5xx — `STORE_FAILED`, `UNSUPPORTED`, `PERMISSION_DEPTH` — including the outages `@authenticated`, `@fresh`, `@permission`, `requireUser()`, `requireFresh()` and `can()` answer 503 themselves, which Yoga's logger never sees; a `report` that throws or rejects is a `process.emitWarning` and never changes the answer. `janusMaskError(fallback)`, the fallback alone, still works.

### Patch Changes

- [#164](https://github.com/softistx/nxgt-janus/pull/164) [`1007c85`](https://github.com/softistx/nxgt-janus/commit/1007c857fd445620dedb05a59001a7161b0a833c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the sign-in route (the routes guide of `@nxgt/janus-hono`) and a sign-in mutation (the errors guide of `@nxgt/janus-graphql`) say to rate-limit password guesses per login and per client, with an example — `@nxgt/janus` counts no failed password.
- Updated dependencies [[`fac44ba`](https://github.com/softistx/nxgt-janus/commit/fac44baa935d90c451d05b942c8158606da2f1b2)]:
  - @nxgt/janus@0.13.0

## 0.3.0

### Minor Changes

- [#162](https://github.com/softistx/nxgt-janus/pull/162) [`e4a596b`](https://github.com/softistx/nxgt-janus/commit/e4a596b66408fbcbd41477737824cf0a0a47a9c0) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Subscriptions over graphql-ws: `janusConnection({ auth, access?, type?, clock?, upgrade? })` answers `onConnect` for graphql-ws's `useServer()`, which authenticates a WebSocket connection from `connectionParams.authorization` — else from the upgrade request's headers and session cookie — and refuses it `4403`, or rejects on an outage so the socket closes `4500`. In Yoga's recommended setup, `useJanus()` builds each operation's `ctx.janus` from that connection's credential, so `@authenticated`, `@fresh` and `@permission` hold unchanged; `context` builds it for a server without Yoga, and `upgrade` reads the upgrade request on Bun. `graphql-ws` is an optional peer, `^6.0.0`.

## 0.2.0

### Minor Changes

- [#160](https://github.com/softistx/nxgt-janus/pull/160) [`1e84cac`](https://github.com/softistx/nxgt-janus/commit/1e84cacac19f2cfa79bd46429c3ff2538adae4f4) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `@fresh(maxAge: Int!)`, on a field, a type or an interface: only a session that proved who it is less than `maxAge` seconds ago — signed in, or confirmed since by `auth.stepUp.confirm` — reaches it. An anonymous request is `UNAUTHENTICATED` 401, an older session `STEP_UP_REQUIRED` 403, which tells the client to ask for a step-up, and an outage `SERVICE_UNAVAILABLE` 503. It is checked after `@authenticated` and before any `@permission`, the smallest `maxAge` that applies holds, and a subscription is checked when it subscribes. A `maxAge` not above zero is a `TypeError` naming the field at start-up. `requireFresh(ctx, '10m')` is the same check in a resolver, taking a duration with its unit and never a bare number. `useJanus({ clock })` is the clock both read — the one given to `janus()` — and the system's without it. `janusTypeDefs` and `graphql/janus.graphqls` declare the new directive. Built on `@nxgt/janus` 0.12's `assertFresh`, which the peer range already requires.

## 0.1.1

### Patch Changes

- Updated dependencies [[`87852d5`](https://github.com/softistx/nxgt-janus/commit/87852d5652adcc9a980d9a5f700d27defadffcd7), [`1c7d59e`](https://github.com/softistx/nxgt-janus/commit/1c7d59eb7e74ee6e10c662af90fbd097a4132199)]:
  - @nxgt/janus@0.12.0

## 0.1.0

### Minor Changes

- [#155](https://github.com/softistx/nxgt-janus/pull/155) [`7dcfad9`](https://github.com/softistx/nxgt-janus/commit/7dcfad9ea0752ea004fd95aa63ae35469f6faf69) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The first release: `@nxgt/janus` in a GraphQL server, as an envelop plugin for GraphQL Yoga or any server built on envelop. `useJanus({ auth, access?, type?, loaders?, conditions? })` puts a lazy `ctx.janus` on every request — authenticated only when a field asks — and applies the directives once per schema. `@authenticated` guards a field, a type or an interface, optionally for some user types; `@permission(name, type, id, onDeny)` lets a field resolve only for a user who holds the permission on the object it names, answering `NOT_FOUND` (or `FORBIDDEN`, from the `JanusPermissionDenial` enum) on a denial, with one check per question per request. `requireUser()` and `can()` do the same in a resolver, `janusMaskError()` answers every `JanusError` with its status — an outage as 503, never 401, 403 or 404 — and the SDL ships as `janusTypeDefs` and `graphql/janus.graphqls`. What no request could pass is refused at start-up. Tested on graphql 16.9.0 and 17, `@graphql-tools/utils` 10.0.0 and 12 and `@envelop/core` 5.

### Patch Changes

- Updated dependencies [[`9e4bbf5`](https://github.com/softistx/nxgt-janus/commit/9e4bbf53891d98be7291f2e7589a5451903bfa73)]:
  - @nxgt/janus@0.11.0
