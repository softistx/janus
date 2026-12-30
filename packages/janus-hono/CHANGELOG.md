# @nxgt/janus-hono

## 0.11.65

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

## 0.11.64

### Patch Changes

- Updated dependencies [[`7826cf6`](https://github.com/softistx/janus/commit/7826cf6131936746538ae9ee5356f84627a420b6)]:
  - @softistx/janus@0.102.0

## 0.11.63

### Patch Changes

- Updated dependencies [[`6337a68`](https://github.com/softistx/janus/commit/6337a68c1ef81392be40f30f8d73f2c866ebe275)]:
  - @softistx/janus@0.101.0

## 0.11.62

### Patch Changes

- Updated dependencies [[`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4), [`c21041b`](https://github.com/softistx/janus/commit/c21041b5fd4f89cefd81d4e20ead7445d014658f), [`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4)]:
  - @softistx/janus@0.100.0

## 0.11.61

### Patch Changes

- Updated dependencies [[`d1098c5`](https://github.com/softistx/janus/commit/d1098c5b860144048da22348c8c6418471589cbe)]:
  - @softistx/janus@0.99.0

## 0.11.60

### Patch Changes

- Updated dependencies [[`7ec09fd`](https://github.com/softistx/janus/commit/7ec09fdf2c5185b3bead8cd39e62e6cccb92ab0b)]:
  - @softistx/janus@0.98.0

## 0.11.59

### Patch Changes

- Updated dependencies [[`74f98cf`](https://github.com/softistx/janus/commit/74f98cf79fdb520f63a059da512f4925d441dcbb)]:
  - @softistx/janus@0.97.0

## 0.11.58

### Patch Changes

- Updated dependencies [[`90870e6`](https://github.com/softistx/janus/commit/90870e6d47f9334ce27c5b7c407602d53cb65c07)]:
  - @softistx/janus@0.96.0

## 0.11.57

### Patch Changes

- Updated dependencies [[`29e44f7`](https://github.com/softistx/janus/commit/29e44f71f553cc20abad0dbe3f220f59b444972c)]:
  - @softistx/janus@0.95.0

## 0.11.56

### Patch Changes

- Updated dependencies [[`5fca848`](https://github.com/softistx/janus/commit/5fca848ff32dddf86d5114b60994505676399d0d)]:
  - @softistx/janus@0.94.0

## 0.11.55

### Patch Changes

- Updated dependencies [[`73fd292`](https://github.com/softistx/janus/commit/73fd29213c5ec8366a2be61be78f94ebf54ba590)]:
  - @softistx/janus@0.93.0

## 0.11.54

### Patch Changes

- Updated dependencies [[`398b5a1`](https://github.com/softistx/janus/commit/398b5a1c5091f34be5b6beca8910e500260a9ee6)]:
  - @softistx/janus@0.92.0

## 0.11.53

### Patch Changes

- Updated dependencies [[`5b47c71`](https://github.com/softistx/janus/commit/5b47c7108c65775256178c22e9d3b08033bb2968)]:
  - @softistx/janus@0.91.0

## 0.11.52

### Patch Changes

- Updated dependencies [[`b834a9f`](https://github.com/softistx/janus/commit/b834a9f76d7e7dc406b0c363ad18aa9ce0ae481a)]:
  - @softistx/janus@0.90.0

## 0.11.51

### Patch Changes

- [#1132](https://github.com/softistx/janus/pull/1132) [`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Publish on npmjs with public access: no token or scope mapping is needed to install. The published tarballs no longer carry the declaration files of the conformance fixtures.
- Updated dependencies [[`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549)]:
  - @softistx/janus@0.89.3

## 0.11.50

### Patch Changes

- Updated dependencies [[`55e35a3`](https://github.com/softistx/janus/commit/55e35a3acdac04142a0892775adf6fadbe90894e)]:
  - @softistx/janus@0.89.0

## 0.11.49

### Patch Changes

- Updated dependencies [[`3c3a6a8`](https://github.com/softistx/janus/commit/3c3a6a8760f7f46293a28bd19dce4f41201c0b28)]:
  - @softistx/janus@0.88.0

## 0.11.48

### Patch Changes

- Updated dependencies [[`a729972`](https://github.com/softistx/janus/commit/a729972295c2a399ddade144c9ef16da89fbf82b)]:
  - @softistx/janus@0.87.0

## 0.11.47

### Patch Changes

- Updated dependencies [[`314f05c`](https://github.com/softistx/janus/commit/314f05cdddd0365c8469d488bbd0f6767d60a5e8)]:
  - @softistx/janus@0.86.0

## 0.11.46

### Patch Changes

- Updated dependencies [[`850d308`](https://github.com/softistx/janus/commit/850d308eb6c1ca3843321b53b2ee3a2743decd8b)]:
  - @softistx/janus@0.85.0

## 0.11.45

### Patch Changes

- Updated dependencies [[`6865ebb`](https://github.com/softistx/janus/commit/6865ebb0cbbd7145a25cac65b21016507b2a4f6a)]:
  - @softistx/janus@0.84.0

## 0.11.44

### Patch Changes

- [#1072](https://github.com/softistx/janus/pull/1072) [`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Edit and replace a service key without losing its owner's integrations. `apiKeys.updateOwned(current, owner, id, { name?, scopes?, details? })` changes a standing service key, token and expiry kept. `apiKeys.rotateOwned(current, owner, id, { lifetime, grace?, name?, scopes?, details? })` inserts a new key (the overrides apply to it only) and ends the old one: at once for `grace` `0` or absent, otherwise at the earlier of its expiry and now plus `grace`, with the new key's id in the old key's `replacedBy`. A key in grace still counts against `service.maxActive` (the key being rotated excepted, so live tokens stay at most `maxActive` plus one), and a new `service.maxGrace` (default `'7d'`) caps `grace`, a longer one being refused `API_KEY_INVALID` with `field: 'grace'`; a replaced key is not in `expiring`. An edit cannot land on a replaced key: `updateApiKey` answers `null` for one. A new 409 `API_KEY_NOT_STANDING` answers a key that is revoked, lapsed or already replaced, and two concurrent rotations of one key leave one winner. Both calls need the new optional store capability `updateApiKey` (`ApiKeyUpdateMethods`), with `update` conformance cases and `ApiKeyStoreCapabilities.update`; the memory and MongoDB stores have it, and `@softistx/janus-kit`'s `KitApiKeyStore` includes it. `@softistx/janus-drizzle` stores it in a new nullable `replaced_by` column: run `alter table api_keys add column replaced_by text collate "C";` (see its migration guide). `@softistx/janus-hono`, `@softistx/janus-graphql` and `@softistx/janus-telemetry` know the new error code. The `createService`, `updateOwned` and `rotateOwned` messages now name their own call. User keys are not covered yet.
- Updated dependencies [[`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188)]:
  - @softistx/janus@0.83.0

## 0.11.43

### Patch Changes

- Updated dependencies [[`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a)]:
  - @softistx/janus@0.82.0

## 0.11.42

### Patch Changes

- Updated dependencies [[`85d4a44`](https://github.com/softistx/janus/commit/85d4a4466a67c3368acced541af9113d0d4fbc8e)]:
  - @softistx/janus@0.81.0

## 0.11.41

### Patch Changes

- Updated dependencies [[`2b0dbe9`](https://github.com/softistx/nxgt-janus/commit/2b0dbe96c81b1f88e74588a84e65c45b3d9577fb)]:
  - @softistx/janus@0.80.0

## 0.11.40

### Patch Changes

- Updated dependencies [[`4fb5bcf`](https://github.com/softistx/nxgt-janus/commit/4fb5bcfb214d04e3c19abc7c28b5fb67ca29bf5d)]:
  - @softistx/janus@0.79.0

## 0.11.39

### Patch Changes

- Updated dependencies [[`d28753d`](https://github.com/softistx/nxgt-janus/commit/d28753ddf3def371d68e660b06e0f88c52f147c3), [`84c83a9`](https://github.com/softistx/nxgt-janus/commit/84c83a9f1c169584b378ec62ba26331911ca0306)]:
  - @softistx/janus@0.78.0

## 0.11.38

### Patch Changes

- Updated dependencies [[`43fea1d`](https://github.com/softistx/nxgt-janus/commit/43fea1d89aee68d530ec6dcfbca467f43111e8aa)]:
  - @softistx/janus@0.77.0

## 0.11.37

### Patch Changes

- Updated dependencies [[`6c8f694`](https://github.com/softistx/nxgt-janus/commit/6c8f694068c68f763329089fb7b35f5a506da395), [`4729f1c`](https://github.com/softistx/nxgt-janus/commit/4729f1c5e7ad4844c10dfd4564cbfbf3fe1d96e7)]:
  - @softistx/janus@0.76.0

## 0.11.36

### Patch Changes

- Updated dependencies [[`49dcac4`](https://github.com/softistx/nxgt-janus/commit/49dcac49cdb8bfb3202f7390faf7e763bc927765), [`894273f`](https://github.com/softistx/nxgt-janus/commit/894273ff1f6883a2e75531146eeb1ed147fee420)]:
  - @softistx/janus@0.75.0

## 0.11.35

### Patch Changes

- Updated dependencies [[`554b1de`](https://github.com/softistx/nxgt-janus/commit/554b1de85689324f39aeb35929ea080fe82016e7)]:
  - @softistx/janus@0.74.0

## 0.11.34

### Patch Changes

- [#935](https://github.com/softistx/nxgt-janus/pull/935) [`d116dec`](https://github.com/softistx/nxgt-janus/commit/d116decfbb9d431e459e008cca9a8cc6add09ae6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - publish to registry.npmjs.org, public; README install section
- Updated dependencies [[`22938c0`](https://github.com/softistx/nxgt-janus/commit/22938c0fdcbe3e90c6f8e8ae5e8efa4d38e970fd)]:
  - @softistx/janus@0.73.1

## 0.11.33

### Patch Changes

- Updated dependencies [[`c08989d`](https://github.com/softistx/nxgt-janus/commit/c08989dc80995a42b037c17f5273c29970370b6a)]:
  - @softistx/janus@0.73.0

## 0.11.32

### Patch Changes

- Updated dependencies [[`484100e`](https://github.com/softistx/nxgt-janus/commit/484100eb5b6fd10fc3b7f3278caf9bdf6bf2072b)]:
  - @softistx/janus@0.72.0

## 0.11.31

### Patch Changes

- Updated dependencies [[`ff9d162`](https://github.com/softistx/nxgt-janus/commit/ff9d162c77b0be6c6703a0ea6d3c156f54692782)]:
  - @softistx/janus@0.71.0

## 0.11.30

### Patch Changes

- Updated dependencies [[`fc6a247`](https://github.com/softistx/nxgt-janus/commit/fc6a24794c31ad9037ce8996d1eb6e17d7e52218)]:
  - @softistx/janus@0.70.0

## 0.11.29

### Patch Changes

- [#880](https://github.com/softistx/nxgt-janus/pull/880) [`66fcbe0`](https://github.com/softistx/nxgt-janus/commit/66fcbe0600adb3dbb3715a0a17ec89fa657f7936) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `socialRoutes()` treats `SOCIAL_STEP_UP_UNMET` (new in `@softistx/janus`, for a social flow started with `stepUp` that the provider's answer does not prove) as the visitor's refusal: the callback redirects to the flow's `returnTo` with `?socialError=SOCIAL_STEP_UP_UNMET` and clears the flow cookie, instead of throwing to `app.onError`. Bump `@softistx/janus` to the release that adds the code.
- Updated dependencies [[`66fcbe0`](https://github.com/softistx/nxgt-janus/commit/66fcbe0600adb3dbb3715a0a17ec89fa657f7936), [`9dbdfd5`](https://github.com/softistx/nxgt-janus/commit/9dbdfd588b80ec5c2d6172284cc6551ec617dfb0)]:
  - @softistx/janus@0.69.0

## 0.11.28

### Patch Changes

- Updated dependencies [[`d521348`](https://github.com/softistx/nxgt-janus/commit/d521348143c93d2dea80dc115adfb640baf5278a)]:
  - @softistx/janus@0.68.0

## 0.11.27

### Patch Changes

- Updated dependencies [[`3cd8a84`](https://github.com/softistx/nxgt-janus/commit/3cd8a8462932b8a4015886bcb54c9289b74bc62e)]:
  - @softistx/janus@0.67.0

## 0.11.26

### Patch Changes

- Updated dependencies [[`32d6288`](https://github.com/softistx/nxgt-janus/commit/32d6288c7538d9716d630f66fb84e63ce8dea046)]:
  - @softistx/janus@0.66.0

## 0.11.25

### Patch Changes

- Updated dependencies [[`8df5702`](https://github.com/softistx/nxgt-janus/commit/8df570286ff6b872b447cd623da576f9e423c409)]:
  - @softistx/janus@0.65.0

## 0.11.24

### Patch Changes

- Updated dependencies [[`a7722d0`](https://github.com/softistx/nxgt-janus/commit/a7722d0c785e9f3f8cff4fa6d3549ad3d893f1b8)]:
  - @softistx/janus@0.64.0

## 0.11.23

### Patch Changes

- Updated dependencies [[`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c)]:
  - @softistx/janus@0.63.0

## 0.11.22

### Patch Changes

- Updated dependencies [[`65505b7`](https://github.com/softistx/nxgt-janus/commit/65505b7a1d060365bb970d0114893c2989f71539)]:
  - @softistx/janus@0.62.0

## 0.11.21

### Patch Changes

- [#759](https://github.com/softistx/nxgt-janus/pull/759) [`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Install from npm.softistx.com; published to npm.softistx.com and GitHub Packages.
- Updated dependencies [[`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659)]:
  - @softistx/janus@0.61.1

## 0.11.20

### Patch Changes

- Updated dependencies [[`bf857ba`](https://github.com/softistx/nxgt-janus/commit/bf857ba7e89d42553d095c16f3c46743e3dd597f)]:
  - @softistx/janus@0.61.0

## 0.11.19

### Patch Changes

- Updated dependencies [[`7b318e2`](https://github.com/softistx/nxgt-janus/commit/7b318e2aa685e147cf2b03fc23b7a5e9ea0077f7), [`6b0e8d1`](https://github.com/softistx/nxgt-janus/commit/6b0e8d1437134794e053b6297f68e344f8c85e62)]:
  - @softistx/janus@0.60.0

## 0.11.18

### Patch Changes

- Updated dependencies [[`6526e13`](https://github.com/softistx/nxgt-janus/commit/6526e135ca4983c0e4eeffba8b3ad61a49bd86f2), [`75c2914`](https://github.com/softistx/nxgt-janus/commit/75c2914b4385713063ccbe46d2281428277205b2), [`0f3f0e5`](https://github.com/softistx/nxgt-janus/commit/0f3f0e5816dc7dfce8d148f0dfaeced5f32b8160)]:
  - @softistx/janus@0.59.0

## 0.11.17

### Patch Changes

- [#700](https://github.com/softistx/nxgt-janus/pull/700) [`3cc1970`](https://github.com/softistx/nxgt-janus/commit/3cc1970c3c02644557b4c905e324d644aa0df61c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `update` now refuses to move the e-mail of a user who holds a second factor (active or waiting) or at least one passkey ([#699](https://github.com/softistx/nxgt-janus/issues/699)). It throws the new `EmailChangeNeedsProofError` (`EMAIL_CHANGE_NEEDS_PROOF`, status 409) and writes nothing: the new address is unproved, and its first proof by code or link would drop the factor and the passkeys. Move such an e-mail with `changeEmail`, which proves the new address and keeps them. An `update` that keeps the e-mail (a change of case included), changes other fields, or targets a user with neither is unchanged. `passkeys.register` also re-reads the e-mail after its insert and withdraws the passkey when it stopped being proved. `janus-hono` and `janus-graphql` answer the code with its 409 through `statusOf`, and `janus-telemetry` records it as a refusal. An exhaustive switch over `JanusErrorCode` must handle `EMAIL_CHANGE_NEEDS_PROOF`.
- Updated dependencies [[`3cc1970`](https://github.com/softistx/nxgt-janus/commit/3cc1970c3c02644557b4c905e324d644aa0df61c)]:
  - @softistx/janus@0.58.0

## 0.11.16

### Patch Changes

- Updated dependencies [[`8422bd9`](https://github.com/softistx/nxgt-janus/commit/8422bd907dc35632bce7486dff8a204ba9296f05), [`c9fb89d`](https://github.com/softistx/nxgt-janus/commit/c9fb89d84a185790f674acc676558d6d1aa2150a)]:
  - @softistx/janus@0.57.0

## 0.11.15

### Patch Changes

- [#686](https://github.com/softistx/nxgt-janus/pull/686) [`75c2628`](https://github.com/softistx/nxgt-janus/commit/75c2628a9a00706f857c2b49ab8f22d9bbd24bcf) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `janus({ magicLink: { enabled: false } })` switches magic-link sign-in off ([#684](https://github.com/softistx/nxgt-janus/issues/684)). `magicLink.request`, `prepare` and `confirm` then throw the new `MagicLinkDisabledError` (`MAGIC_LINK_DISABLED`, status 404) before any store access, so nothing is counted, issued, spent or sent. `auth.magicLink.enabled` exposes the state so a UI can hide the button. The default is `true`: nothing changes for current consumers. `janus-hono` and `janus-graphql` answer the code with its 404 through `statusOf`, and `janus-telemetry` records it as a refusal, not a failure. An exhaustive switch over `JanusErrorCode` must handle `MAGIC_LINK_DISABLED`.
- Updated dependencies [[`75c2628`](https://github.com/softistx/nxgt-janus/commit/75c2628a9a00706f857c2b49ab8f22d9bbd24bcf)]:
  - @softistx/janus@0.56.0

## 0.11.14

### Patch Changes

- Updated dependencies [[`6d88c18`](https://github.com/softistx/nxgt-janus/commit/6d88c18990daf2763cd7bfa48a39c8f7ba25f063)]:
  - @softistx/janus@0.55.0

## 0.11.13

### Patch Changes

- Updated dependencies [[`d0f2604`](https://github.com/softistx/nxgt-janus/commit/d0f2604bb71e947bc0612d65a8ed78217c35b74a), [`ef5450e`](https://github.com/softistx/nxgt-janus/commit/ef5450eb52ffa159540379cdfb152ab3e775f57a)]:
  - @softistx/janus@0.54.0

## 0.11.12

### Patch Changes

- Updated dependencies [[`2e43c66`](https://github.com/softistx/nxgt-janus/commit/2e43c66891cbfe6564183c794ec205168e78281b), [`7332dcf`](https://github.com/softistx/nxgt-janus/commit/7332dcf89946f18a7ba6b8cdbfd6cb18d650b28b)]:
  - @softistx/janus@0.53.0

## 0.11.11

### Patch Changes

- Updated dependencies [[`855ea05`](https://github.com/softistx/nxgt-janus/commit/855ea05e434c2361b21b986c88ab779e6375832d)]:
  - @softistx/janus@0.52.0

## 0.11.10

### Patch Changes

- Updated dependencies [[`43e80ce`](https://github.com/softistx/nxgt-janus/commit/43e80cedb75be2b57ff2b0e22393bf762eeb09eb)]:
  - @softistx/janus@0.51.0

## 0.11.9

### Patch Changes

- Updated dependencies [[`4d06e5e`](https://github.com/softistx/nxgt-janus/commit/4d06e5e12ec15bc59d7e99b4020593f88dd27ffc)]:
  - @softistx/janus@0.50.0

## 0.11.8

### Patch Changes

- Updated dependencies [[`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268)]:
  - @softistx/janus@0.49.0

## 0.11.7

### Patch Changes

- [#605](https://github.com/softistx/nxgt-janus/pull/605) [`9570691`](https://github.com/softistx/nxgt-janus/commit/9570691233cf68b3fb986ae52692b7473f5a4ad7) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `invitations.list`: `nextCursor` now carries a fingerprint of the list it was issued for (scope, status, role, ref and order). Passed back with another filter or order, it is refused with the new `CursorFilterMismatchError` (`CURSOR_FILTER_MISMATCH`, 400) instead of paging through the other list; a cursor that is not one `list` issued stays `INVALID_CURSOR`. The binding is in the core, so every store has it, and stores still receive and return plain ids. `janus-graphql` answers the new error as `BAD_USER_INPUT`; `janus-hono` and `janus-telemetry` know the code. Cursors are opaque: one held from before this release is `INVALID_CURSOR`, so a client restarts its paging after the upgrade.
- Updated dependencies [[`55f2f3f`](https://github.com/softistx/nxgt-janus/commit/55f2f3f2a589cf11b25d6af7275e8cee231ea481), [`9570691`](https://github.com/softistx/nxgt-janus/commit/9570691233cf68b3fb986ae52692b7473f5a4ad7)]:
  - @softistx/janus@0.48.0

## 0.11.6

### Patch Changes

- Updated dependencies [[`37df454`](https://github.com/softistx/nxgt-janus/commit/37df454839b3ffb2c35a26e32189720ade4be775), [`2bf2fcb`](https://github.com/softistx/nxgt-janus/commit/2bf2fcbd557caab29ccc716b0efc295e7901a915), [`8e176af`](https://github.com/softistx/nxgt-janus/commit/8e176af2be6e5899efeaff59ba049c81187af9d8), [`6b2b94c`](https://github.com/softistx/nxgt-janus/commit/6b2b94cc4192b875aac437233d5bba05c2eb066e)]:
  - @softistx/janus@0.47.0

## 0.11.5

### Patch Changes

- Updated dependencies [[`fd9bd79`](https://github.com/softistx/nxgt-janus/commit/fd9bd79b0ae1e640d5141bc57e46d57faaea995d)]:
  - @softistx/janus@0.46.0

## 0.11.4

### Patch Changes

- Updated dependencies [[`61fea02`](https://github.com/softistx/nxgt-janus/commit/61fea02ea3be04ac9c163ff5d11a27b1f95fb629), [`97b157d`](https://github.com/softistx/nxgt-janus/commit/97b157d6f6971da03bfb65c4b80bc9668f7eec51)]:
  - @softistx/janus@0.45.0

## 0.11.3

### Patch Changes

- [#539](https://github.com/softistx/nxgt-janus/pull/539) [`94d954e`](https://github.com/softistx/nxgt-janus/commit/94d954e88cfefea5751eb43e30741fb98cdcac34) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Security fix: a response that carries a single-use challenge, a social flow cookie or a session cookie is no longer cacheable. `passkeyRoutes()`'s `POST /registration-options` and `POST /step-up` (`challenge`) and `POST /sign-in` (session cookie), `socialRoutes()`'s start and link redirects (the flow cookie) and its callback once the flow is spent (a session cookie, or `onSecondFactor`'s challenge), and `sendSession()` itself now send `Cache-Control: no-store`. `session()` does the same on the response where it re-sends a renewed session, and only there. The built-in routes never answer a session token in a body; set the header yourself on your own routes that do.

## 0.11.2

### Patch Changes

- Updated dependencies [[`fd7e81e`](https://github.com/softistx/nxgt-janus/commit/fd7e81e365752293e303f72db0501c0d56b3a9a6), [`c4a0c2d`](https://github.com/softistx/nxgt-janus/commit/c4a0c2dd3182a0e703ec8b191eb9f682b3b1f7af)]:
  - @softistx/janus@0.44.0

## 0.11.1

### Patch Changes

- [#487](https://github.com/softistx/nxgt-janus/pull/487) [`226ea08`](https://github.com/softistx/nxgt-janus/commit/226ea08337a823386492a6f7d9f3fab209d6176d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `janus({ invitations })` adds `auth.invitations`: `issue`, `resend`, `revoke`, `list` and `preview`. The block takes the store (`createMemoryInvitations()`), `type` (required with several user types), `lifetime` (`'7d'`), `maxPending`, `create`, `onAccepted` (read by `accept`, which follows) and `events`. `issue` answers `{ invitation, code }` once, a 32-byte code of which only the sha256 is stored. Issuing again for an address that has a pending invitation, lapsed or not, revokes it and makes a new one. `resend` gives a pending invitation a new code and lifetime; `revoke` takes it back; `list` pages one scope's invitations oldest first; `preview` reads the invitation a code names without spending it, narrowed to an `InvitationPreview` (`id`, `scope`, `email`, `name`, `role`, `locale`, `expiresAt`, and `needsPassword`, so the page can show its password field before it calls `accept`) since it is unauthenticated. `resend` of a lapsed invitation takes a place like an `issue`, so with `maxPending` set it is refused with `INVITATION_LIMIT` when the scope is full.
  
  Three new refusals: `INVITATION_INVALID` (400, `field`), `INVITATION_LIMIT` (409, `maxActive`) and `INVITATION_NOT_PENDING` (409), with `InvitationInvalidError`, `InvitationLimitError` and `InvitationNotPendingError`; an exhaustive switch over `JanusErrorCode` must handle them. `JanusError['field']` also names `scope`, `email`, `role`, `locale`, `invitedBy` and `code`. The events (`invitation.issued`, `invitation.resent`, `invitation.revoked`) go to the block's own listener and never carry the address or the code. `assertInvitationStore` checks a store's shape, as `assertApiKeyStore` does. `invitations` is a reserved user type name.
  
  `@softistx/janus-telemetry` classifies the new codes as refusals. `@softistx/janus-hono` and `@softistx/janus-graphql` carry `maxActive` on `INVITATION_LIMIT` and `field` on `INVITATION_INVALID`.
- Updated dependencies [[`029d3d4`](https://github.com/softistx/nxgt-janus/commit/029d3d4848a603f43afedc3321c25557dcdecd04), [`226ea08`](https://github.com/softistx/nxgt-janus/commit/226ea08337a823386492a6f7d9f3fab209d6176d), [`a6ab575`](https://github.com/softistx/nxgt-janus/commit/a6ab5752b373b1f2b300b0142f5161ceaa1fadd6)]:
  - @softistx/janus@0.43.0

## 0.11.0

### Minor Changes

- [#438](https://github.com/softistx/nxgt-janus/pull/438) [`d7b5a22`](https://github.com/softistx/nxgt-janus/commit/d7b5a228b6bd2dfc96224463c739172a6ff8eee2) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `passkeyRoutes(auth, options?)` (and `bindJanus(...).passkeyRoutes(options?)`), opt-in JSON routes for passkeys as a second factor: `GET /` lists the user's passkeys, `POST /registration-options` and `POST /` register one, `POST /:credentialId/rename` and `DELETE /:credentialId` manage them, `POST /sign-in` answers a sign-in's second factor with an assertion (session cookie, optional device cookie, `onSignedIn` for a bearer client), and `POST /step-up` with `POST /step-up/confirm` step up by passkey (409 for a type that cannot). Refusals go through `janusErrors()`; `bodyOf()` now carries `field: 'name'` for `PASSKEY_INVALID` and `maxActive` for `PASSKEY_LIMIT`. Needs `@softistx/janus` with passkeys. With several user types, `passkeyRoutes(auth, { type })` reads `auth[type].passkeys`, `.secondFactor` and `.stepUp`, and `type` is required (a compile error without it or with an unknown one). `bindJanus({ auth })` now always binds `passkeyRoutes` at runtime (`Object.keys` includes it; only the types hide it).

### Patch Changes

- Updated dependencies [[`519f5a7`](https://github.com/softistx/nxgt-janus/commit/519f5a74d99604830a7b7b5a8c5f596f50ee3946), [`79654ce`](https://github.com/softistx/nxgt-janus/commit/79654ce888d6ce6974d078055c69b476550d1753), [`a1d3caf`](https://github.com/softistx/nxgt-janus/commit/a1d3caf90f182772792e0a0450739beaf68db5d0), [`f61b81a`](https://github.com/softistx/nxgt-janus/commit/f61b81aa10d32c0a5667b75757249338a2a68183)]:
  - @softistx/janus@0.42.0

## 0.10.4

### Patch Changes

- [#414](https://github.com/softistx/nxgt-janus/pull/414) [`2c7cd4b`](https://github.com/softistx/nxgt-janus/commit/2c7cd4bda7b6450788edfe63b40adc22992eeaf9) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `deviceOf` and `sendDevice` call the device cookie `@softistx/janus` now exports, with the same cookie and API; the peer range on `@softistx/janus` rises to the release that exports it. `sendSession` and `sendDevice` throw a `RangeError` when the device cookie's `maxAge` is `NaN`, infinite, negative, or above 34560000 (400 days), as it did above 400 days; a negative value used to leave `Max-Age` out and `NaN` was not refused. Hono's other refusals stay, now raised as `TypeError`s by `deviceCookie`: an invalid cookie name, a `__Secure-` name without `secure`, a `__Host-` name without `secure`, with a `path` other than `/` or with a `domain`, and a `;`, CR or LF in `domain`, `path` or `sameSite`.
- Updated dependencies [[`2c7cd4b`](https://github.com/softistx/nxgt-janus/commit/2c7cd4bda7b6450788edfe63b40adc22992eeaf9)]:
  - @softistx/janus@0.41.0

## 0.10.3

### Patch Changes

- [#404](https://github.com/softistx/nxgt-janus/pull/404) [`a43bd41`](https://github.com/softistx/nxgt-janus/commit/a43bd41a3aa89906aba46b01ae46fa0a80f4052b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `bodyOf()` and `janusErrors()` pass `retryAfter` on for a `CODE_INVALID` refused by the per-user app-code window (with the `Retry-After` header), beside `attemptsLeft`.
- Updated dependencies [[`4ad42ff`](https://github.com/softistx/nxgt-janus/commit/4ad42ffdc21b84b0a27254eef8d3e07ce0ef3233)]:
  - @softistx/janus@0.40.0

## 0.10.2

### Patch Changes

- [#392](https://github.com/softistx/nxgt-janus/pull/392) [`a123440`](https://github.com/softistx/nxgt-janus/commit/a123440b05f742b3ac56dbc20c07a8f62cef8a1f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `social.complete` takes an optional `purpose` (`'signIn'` or `'link'`) and refuses a flow of the other kind with the new code `FLOW_PURPOSE_MISMATCH` (`SocialError`, 400, `flowSpent: true`), before the provider is called and before any link or session. `start` and `link` answer the same kind of `flow` string and only `complete` told them apart, so an endpoint meant to finish a link could sign in a sign-in flow. Left out, either kind is accepted as before. A `switch` over `JanusErrorCode` must handle the new member. `janus-hono` treats it as a visitor's refusal (a `?socialError=` redirect), and `janus-telemetry` as a `refusal`. Fixes [#391](https://github.com/softistx/nxgt-janus/issues/391).
- Updated dependencies [[`a123440`](https://github.com/softistx/nxgt-janus/commit/a123440b05f742b3ac56dbc20c07a8f62cef8a1f)]:
  - @softistx/janus@0.39.0

## 0.10.1

### Patch Changes

- [#384](https://github.com/softistx/nxgt-janus/pull/384) [`bc217b5`](https://github.com/softistx/nxgt-janus/commit/bc217b58b10f10df63a2a757ae2ceddbb2f4d1fd) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs and types tests name the `@softistx/*` packages (mongo, redis, drizzle, telemetry, mail and its transports) in place of the `@nxgt/*` ones they moved from. No code change.
- Updated dependencies [[`bc217b5`](https://github.com/softistx/nxgt-janus/commit/bc217b58b10f10df63a2a757ae2ceddbb2f4d1fd)]:
  - @softistx/janus@0.38.1

## 0.10.0

### Minor Changes

- [#374](https://github.com/softistx/nxgt-janus/pull/374) [`4b74d0c`](https://github.com/softistx/nxgt-janus/commit/4b74d0c8187d3c4492dacaea00d7f8f1130a3803) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `socialRoutes(auth, options)` and `j.socialRoutes(options)`: a Hono sub-app for sign-in through an external provider. `GET /:provider` sets the flow cookie and redirects to the provider; `GET /:provider/callback` completes the flow, sends the session cookie and redirects to the path the flow was started with (a second factor goes to `onSecondFactor`); `POST /:provider/link` and `DELETE /links/:provider/:accountId` link and unlink behind `session()` and `fresh()`. A refusal is a 302 with `?socialError=<code>`, never a body; the flow cookie stays when the core refused before spending the flow, and the redirect path comes only from the core's answer, checked again as a path of your site.

### Patch Changes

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

- [#309](https://github.com/softistx/nxgt-janus/pull/309) [`bebcfce`](https://github.com/softistx/nxgt-janus/commit/bebcfcebd0da3abf02078fceaef9fa8f151436f6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept API keys on chosen routes: `session(auth, { apiKey: true })` also accepts a key-shaped bearer and sets `c.var.principal` (`via: 'session' | 'apiKey'`) and `c.var.apiKey` (`null` for a session) beside `c.var.user`; `c.var.session` is `null` for a key. New `PrincipalEnv` type, also on `bindJanus`'s `j.session`. `fresh()` refuses a key with `STEP_UP_REQUIRED` (`reason: 'apiKey'`). `bodyOf` and `janusErrors()` carry `maxActive` on `API_KEY_LIMIT` and `field` on `API_KEY_INVALID`. Without the option nothing changes; a computed `apiKey` boolean beside `required: true` leaves `c.var.user` nullable. The routes guide gains an API keys section with a per-key rate-limit recipe keyed on `principal.apiKey.id`. Needs `@nxgt/janus` with `apiKeys`; the peer range moves with the workspace.

### Patch Changes

- Updated dependencies [[`f66234a`](https://github.com/softistx/nxgt-janus/commit/f66234a6d91a61d5fc08150d9b2fa24bc210885a), [`435a5ba`](https://github.com/softistx/nxgt-janus/commit/435a5ba6e076ccd9889f8480b67d40a192860b30), [`dc9854b`](https://github.com/softistx/nxgt-janus/commit/dc9854b70d3eb8277ccae5f7888261e521619bb5), [`1eea0ed`](https://github.com/softistx/nxgt-janus/commit/1eea0edf2f8234de7953db37c3f83a97ce101671)]:
  - @nxgt/janus@0.36.0

## 0.7.18

### Patch Changes

- Updated dependencies [[`c4f25d3`](https://github.com/softistx/nxgt-janus/commit/c4f25d32bbf0687d948682d5d30dcbb4f22a1221)]:
  - @nxgt/janus@0.35.0

## 0.7.17

### Patch Changes

- [#291](https://github.com/softistx/nxgt-janus/pull/291) [`9981a1a`](https://github.com/softistx/nxgt-janus/commit/9981a1a52af54eb5ac9e09d88367bccba7a7e118) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Document `EMAIL_UNVERIFIED` as a 403 in the route error tables, and cover it in the status spec.
- Updated dependencies [[`9981a1a`](https://github.com/softistx/nxgt-janus/commit/9981a1a52af54eb5ac9e09d88367bccba7a7e118)]:
  - @nxgt/janus@0.34.0

## 0.7.16

### Patch Changes

- Updated dependencies [[`082162c`](https://github.com/softistx/nxgt-janus/commit/082162c2446a5930db18696b5c9e5183a3749846)]:
  - @nxgt/janus@0.33.0

## 0.7.15

### Patch Changes

- Updated dependencies [[`37f7928`](https://github.com/softistx/nxgt-janus/commit/37f79283a83abdd483e2e8b23e6211d1c3a17d6b)]:
  - @nxgt/janus@0.32.0

## 0.7.14

### Patch Changes

- Updated dependencies [[`4399268`](https://github.com/softistx/nxgt-janus/commit/43992681462f21aa54f26016e68dd955cbefe06e)]:
  - @nxgt/janus@0.31.0

## 0.7.13

### Patch Changes

- Updated dependencies [[`689e0ce`](https://github.com/softistx/nxgt-janus/commit/689e0ce3ab57d3dfc3a9e0f08dd6aad8ebdf44f6)]:
  - @nxgt/janus@0.30.0

## 0.7.12

### Patch Changes

- [#258](https://github.com/softistx/nxgt-janus/pull/258) [`a88acf0`](https://github.com/softistx/nxgt-janus/commit/a88acf0f4e364f413a2b3ad0ae1d11494ffb0241) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Write a user's avatar: `auth.<type>.avatar.set(user, { id }, { ifVersion? })` and `avatar.remove(user, { ifVersion? })` (on the root, `auth.avatar.set`, with several user types, finding the type from the user's record). Janus stores only the id your application chose; upload the image to your own storage first, under a fresh id such as `crypto.randomUUID()`, then call `set`. The user comes back with `user.avatar`.
  
  - `set` refuses an id that is not a non-empty string of at most 512 characters that every store can keep, with the new `AVATAR_ID_INVALID` (400, `AvatarIdInvalidError`), before reading anything. Setting the id the user already has, or removing an absent avatar, writes and sends nothing.
  - Two new user events, `user.avatarChanged` and `user.avatarRemoved`, carry `formerAvatarId`: the id of the image the write let go, which is how your listener deletes it from storage. `UserEventType` gains both, so a `switch` on `event.type` that was exhaustive needs two cases. `formerAvatarId` stays in the process that wrote the event, as `formerEmail` does.
  - `avatar` can no longer name a user type (a compile error, and a `TypeError` for a JavaScript caller).
  - These are server-side methods with no access or freshness check, like `update`: whether a request may change an avatar is the application's to decide.
  
  **`@nxgt/janus-webhooks`** and **`@nxgt/janus-webhooks-redis`** accept the two new event types (`webhooks({ endpoints })` posts them to endpoints whose `types` include them, all of them when `types` is absent, and a queue reads them back). **Upgrade every receiver's `@nxgt/janus-webhooks` before the sender**: an older `verifyWebhook` answers `null` for a type it does not know, and a 0.5.x queue process fails a claim of one with `STORE_FAILED`. Give an endpoint the `types` it knows until then.
  
  **`@nxgt/janus-telemetry`** writes `janus.avatar.set` and `janus.avatar.removed` with the `user.id` and `janus.user.type` (the root form's too), never the avatar id.
  
  **`@nxgt/janus-hono`** only recognises the new `AVATAR_ID_INVALID` code in its tests and docs: it answers 400 `{ code }`.
- Updated dependencies [[`a88acf0`](https://github.com/softistx/nxgt-janus/commit/a88acf0f4e364f413a2b3ad0ae1d11494ffb0241), [`a953d84`](https://github.com/softistx/nxgt-janus/commit/a953d845ff61140be80af7fd3eb805876f1e1b38)]:
  - @nxgt/janus@0.29.0

## 0.7.11

### Patch Changes

- Updated dependencies [[`ba8ac81`](https://github.com/softistx/nxgt-janus/commit/ba8ac81c6f8149b0063541172c994ed5e5990b91)]:
  - @nxgt/janus@0.28.0

## 0.7.10

### Patch Changes

- Updated dependencies [[`9783db4`](https://github.com/softistx/nxgt-janus/commit/9783db4f9f68585f45821ce7013aa65d4c4ab5dc)]:
  - @nxgt/janus@0.27.0

## 0.7.9

### Patch Changes

- Updated dependencies [[`1795b95`](https://github.com/softistx/nxgt-janus/commit/1795b952cc3070c72034ca8aedb7457c45888fde)]:
  - @nxgt/janus@0.26.0

## 0.7.8

### Patch Changes

- Updated dependencies [[`edabeb3`](https://github.com/softistx/nxgt-janus/commit/edabeb310e1e944c0f555979d5f119302f35618b)]:
  - @nxgt/janus@0.25.0

## 0.7.7

### Patch Changes

- Updated dependencies [[`7e3bfc8`](https://github.com/softistx/nxgt-janus/commit/7e3bfc837dc8586a41f7630dc98fd48ee199622f), [`04f378c`](https://github.com/softistx/nxgt-janus/commit/04f378c37a55d6b6c9609aab4394e749c6950be2), [`311c80d`](https://github.com/softistx/nxgt-janus/commit/311c80db5875e9e878dfff946b71deac6bf58b16)]:
  - @nxgt/janus@0.24.0

## 0.7.6

### Patch Changes

- Updated dependencies [[`349664c`](https://github.com/softistx/nxgt-janus/commit/349664c16b994a4957ad2e37580b67fd0f2cb22d), [`edbd4f3`](https://github.com/softistx/nxgt-janus/commit/edbd4f3b5a2faed9e2ee8a59ead8910b4b9031ff)]:
  - @nxgt/janus@0.23.0

## 0.7.5

### Patch Changes

- [#211](https://github.com/softistx/nxgt-janus/pull/211) [`01867bc`](https://github.com/softistx/nxgt-janus/commit/01867bc438ec82cdcf867ab755a2af72874346bc) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept TypeScript 7 as well as 6: the `typescript` peer is `^6.0.3 || ^7.0.0`. The packages use TypeScript for its type-level API only, and the type tests, including every compile-time refusal, pass under 7.0.2.
- Updated dependencies [[`01867bc`](https://github.com/softistx/nxgt-janus/commit/01867bc438ec82cdcf867ab755a2af72874346bc)]:
  - @nxgt/janus@0.22.1

## 0.7.4

### Patch Changes

- Updated dependencies [[`8d9256d`](https://github.com/softistx/nxgt-janus/commit/8d9256dc52bf0c4dd5d489cad37c469cdd7ba812)]:
  - @nxgt/janus@0.22.0

## 0.7.3

### Patch Changes

- Updated dependencies [[`d450195`](https://github.com/softistx/nxgt-janus/commit/d450195141da06ffb138dd74159ee2865bdd7369)]:
  - @nxgt/janus@0.21.0

## 0.7.2

### Patch Changes

- [#204](https://github.com/softistx/nxgt-janus/pull/204) [`e064597`](https://github.com/softistx/nxgt-janus/commit/e0645973a37b64ddd47aa4540fd195172888f9b6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **E-mail requests in two steps: `prepare`, then `send()`.** `magicLink.prepare(email)`, `signInCode.prepare(email)` and `resetPassword.prepare(email)` validate the input as `request` does, normalise the address and count it against the mail throttle — `MailThrottledError` (`MAIL_THROTTLED`, `retryAfter`) past the limit — and **look nobody up**: the same store calls for any address, none with `mail: { throttle: false }`. `send()` on the answer does the rest of `request` — the lookup, the token issued, the earlier ones spent — and answers what `request` answers, `null` for nobody, **without counting again**. It runs once: a second call, or one after a `send()` that failed, is a `TypeError` (`magicLink.prepare(…).send: already called — a prepared request sends once; call magicLink.prepare again for another`), so each `prepare` permits exactly one issue and nothing a caller passes skips the count. An application that runs `request` in the background, so its time does not tell an account from nobody, can now answer `MAIL_THROTTLED` in the visitor's request and send in the background.
  
  `@nxgt/janus`: `signInCode.prepare` also answers the `challenge`, minted before the lookup, so the visitor's cookie is set whoever holds the address and no decoy is needed; `send()` issues the code under it. New types `PreparedRequest<Issued>` (`{ send() }`, for a link and a reset) and `PreparedCode<U>` (`{ challenge, send() }`). `request(email)` is unchanged; it is now `prepare`, then `send()`. `verifyEmail.send` and `stepUp.request` have no `prepare`: they are counted per user, for a user the application already holds, so their time tells nothing about who has an account. Five new compile-time refusals (160 in all).
  
  `@nxgt/janus-telemetry`: `prepare` is traced like any flow and writes `janus.mail.throttled` (`janus.mail.flow: magicLink.prepare`) past its limit; the `send()` of what it answers is traced as `janus.<type>.magicLink.prepare.send` and writes `janus.magicLink.sent` or `janus.signInCode.sent`, as `request` does. Needs `@nxgt/janus` 0.20 for the new flows.
  
  `@nxgt/janus-hono` and `@nxgt/janus-graphql`: docs only — the routes guide's code, link and reset routes, and the errors guide's mutation, use `prepare` in the request and `send()` after the answer.
- Updated dependencies [[`e064597`](https://github.com/softistx/nxgt-janus/commit/e0645973a37b64ddd47aa4540fd195172888f9b6), [`9629708`](https://github.com/softistx/nxgt-janus/commit/962970815238b4e6684256c9e891b2e662d76b68)]:
  - @nxgt/janus@0.20.0

## 0.7.1

### Patch Changes

- Updated dependencies [[`3a4ecaa`](https://github.com/softistx/nxgt-janus/commit/3a4ecaada09a5063c9c803bab383f9c8d2fcb5e3)]:
  - @nxgt/janus@0.19.0

## 0.7.0

### Minor Changes

- [#198](https://github.com/softistx/nxgt-janus/pull/198) [`62a838f`](https://github.com/softistx/nxgt-janus/commit/62a838fe2bbb25743c556c80e7c3bd4bc8a49232) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Behaviour change — the requests that hand out something to e-mail are now throttled, on by default.** Past five requests of one flow in a 10-minute window, `magicLink.request`, `signInCode.request` and `resetPassword.request` — counted **per address**, normalised, whatever the user type — and `verifyEmail.send` and a `stepUp.request` that e-mails a code — counted **per user** — throw `MailThrottledError`, code `MAIL_THROTTLED` (`statusOf` → 429), with `retryAfter`, the seconds until the next window, and **issue nothing**: no token, code or challenge is minted, and **nothing is spent — the last link or code sent still works**, whoever asked for it, so somebody asking for an address in a loop cannot lock its owner out: the owner's last e-mail confirms. The default window, `'10m'`, is no longer than the shortest default token lifetime (`signInCode` and `stepUp`), so under the default lifetimes the last one sent outlives the refusal; a window longer than a lifetime you set leaves a gap. Each flow counts on its own. An address nobody holds is counted before anything is looked up and refused alike past the limit — under it, it still answers `null` — so being throttled never tells who has an account. A step-up confirmed with the app sends nothing and is not counted. Nothing locks: the next window answers again. The message is `<call>: too many e-mails asked for this address — the last one sent still works; use it, or wait for the next window` (or `… for this user — …`): tell the visitor to use the last e-mail they received. One client asking for many addresses is not counted — janus never sees an IP — so keep a per-client ceiling of your own: `@nxgt/redis` 0.5.0 and later has `defineRateLimit` and `bindRateLimit`, whose `enforce()` throws `GuardError` `RATE_LIMITED` with a `retryAfter` in milliseconds. `janus({ mail: { throttle: { attempts, window } } })` changes the limit, and **`mail: { throttle: false }` turns it off** — a test suite that makes more than five of one request for one address or user over a `fixedClock` needs one or the other. The counts live in the tokens store as `secondFactor` tokens named by a keyed hash of the flow and the address or user — no change for adapters; a flushed or evicting Redis forgets them, and on PostgreSQL they add a row per flow, address and window to the lapsed tokens to delete on a schedule. **A tokens store that cannot count now fails those requests with `STORE_FAILED`** (fail closed), and issues nothing. `JanusErrorCode` gains `MAIL_THROTTLED` and `JanusErrorStatus` gains `429`: a `switch` over either that is exhaustive stops compiling until it handles them. New exports: `MailThrottledError`, `MailConfig`, `MailThrottleConfig`. Five new compile-time refusals (152 in all). `@nxgt/janus-hono`: `bodyOf()` answers `{ code: 'MAIL_THROTTLED', retryAfter }` and `janusErrors()` answers 429 with a `Retry-After` header. `@nxgt/janus-graphql`: `janusGraphQLError()` answers status 429, the message `Too many requests, retry later`, `retryAfter` in `extensions` and a `Retry-After` header in `extensions.http.headers`. `@nxgt/janus-telemetry`: `MAIL_THROTTLED` is a refusal, so its span stays `ok`, and a throttled request writes a `janus.mail.throttled` warning with `janus.mail.flow` and `janus.mail.retryAfter` — never the address.

### Patch Changes

- Updated dependencies [[`62a838f`](https://github.com/softistx/nxgt-janus/commit/62a838fe2bbb25743c556c80e7c3bd4bc8a49232), [`9fd9e98`](https://github.com/softistx/nxgt-janus/commit/9fd9e987226994c551ae49b27277f52eba605f03)]:
  - @nxgt/janus@0.18.0

## 0.6.0

### Minor Changes

- [#181](https://github.com/softistx/nxgt-janus/pull/181) [`c0a91ca`](https://github.com/softistx/nxgt-janus/commit/c0a91ca63f7baf8285bc6a73f8cad50410531070) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The device cookie: `deviceOf(c, options?)` reads it for a sign-in's `device`, and `sendSession` sets it — or sets it again, for another `maxAge` — whenever the answer carries a `deviceToken`.
  
  ```ts
  const signedIn = await auth.signIn({ email, password }, { device: deviceOf(c) });
  const user = sendSession(c, auth, signedIn);
  ```
  
  - `sendSession(c, auth, signedIn, { device })` and `DeviceCookieOptions`: `janus-device` (`DEVICE_COOKIE`), HttpOnly, Secure, `SameSite=Lax`, `Path=/`, 400 days. Give `deviceOf` the same options. `signOut` leaves it: the device stays known.
  - Two new compile-time refusals: 28.

### Patch Changes

- Updated dependencies [[`c0a91ca`](https://github.com/softistx/nxgt-janus/commit/c0a91ca63f7baf8285bc6a73f8cad50410531070)]:
  - @nxgt/janus@0.17.0

## 0.5.2

### Patch Changes

- [#174](https://github.com/softistx/nxgt-janus/pull/174) [`d62a6c6`](https://github.com/softistx/nxgt-janus/commit/d62a6c6db1520d917480e812bb7a99d75091a4f8) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: troubleshooting names `magicLink.confirm` and `signInCode.confirm` beside `signIn` for the `SignInResult` compiler error, and has an entry for the `403 Forbidden` that Hono's `csrf()` answers on `POST /sign-in/link`.

- [#178](https://github.com/softistx/nxgt-janus/pull/178) [`819c954`](https://github.com/softistx/nxgt-janus/commit/819c95494bdefe372284ef25a630c3f601d7765a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the routes guide's sign-in link page is sent with `Referrer-Policy: strict-origin` instead of `no-referrer`. With `no-referrer` the browser posts the page's form with `Origin: null`, so `csrf({ origin })` answered 403 wherever it fell back to the `Origin` (no `Sec-Fetch-Site` on plain HTTP off `localhost`, or an older browser). `strict-origin` still keeps the token out of any `Referer` — only the origin is sent. The troubleshooting entry for that `403` points to it.
- Updated dependencies [[`530e301`](https://github.com/softistx/nxgt-janus/commit/530e301eaf523af0b4f1d637e1990564bde70489), [`fba19d4`](https://github.com/softistx/nxgt-janus/commit/fba19d47836fb4dfbe11df7e5a184284082ac061), [`819c954`](https://github.com/softistx/nxgt-janus/commit/819c95494bdefe372284ef25a630c3f601d7765a)]:
  - @nxgt/janus@0.16.0

## 0.5.1

### Patch Changes

- [#171](https://github.com/softistx/nxgt-janus/pull/171) [`c69356d`](https://github.com/softistx/nxgt-janus/commit/c69356da514446558f728ac45981aaecef88be1d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the routes guide has "A link sent by e-mail" — the request route, a `GET` page that spends nothing and echoes only a token of the token's shape, the `POST` that confirms behind Hono's `csrf()` and redirects with `303`, and the second factor's challenge handed on.
- Updated dependencies [[`c69356d`](https://github.com/softistx/nxgt-janus/commit/c69356da514446558f728ac45981aaecef88be1d), [`3468e6b`](https://github.com/softistx/nxgt-janus/commit/3468e6b1e010e2e50cb0e2e0cf299f469aadf906)]:
  - @nxgt/janus@0.15.0

## 0.5.0

### Minor Changes

- [#169](https://github.com/softistx/nxgt-janus/pull/169) [`b3c2487`](https://github.com/softistx/nxgt-janus/commit/b3c248732df07bac2d5ca4e8d218092b491b7b10) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **Behaviour change — `signIn` now throttles password guessing, on by default.** Past ten passwords tried at one login in a 15-minute window, `signIn` answers `CREDENTIALS_INVALID` with `reason: 'throttled'` and `retryAfter` — the seconds until the next window — **even for the right password**, until the window ends. Nothing locks: the next window signs in. A login nobody holds is counted as a registered one is, so the throttle does not reveal which logins exist; a password sign-in that opens a session starts the login's count again — with a second factor active, only its code or a recovery code does, so the password alone buys no more than ten challenges per window; the count is taken before anything is compared, so of twenty passwords tried at once exactly ten are. `janus({ signIn: { throttle: { attempts, window } } })` changes the limit, and **`signIn: { throttle: false }` turns it off** — a test suite that tries more than ten wrong passwords at one login over a `fixedClock` needs one or the other. The counts live in the tokens store as `secondFactor` tokens named by a keyed hash of the login — no change for adapters, and a flushed or evicting Redis forgets them. **On PostgreSQL, lapsed tokens are never collected**: every login tried, registered or not, adds a row per window, so schedule `delete from tokens where expires_at < now() - interval '1 hour'` (schema-qualified if your tables have their own schema). Somebody who knows a login can keep its password sign-in shut by trying ten passwords every window; a sign-in code, when wired, still opens it. **A tokens store that cannot count now fails every password sign-in with `STORE_FAILED`** (fail closed), where before `signIn` read no token. `JanusError` gains `retryAfter`, and `CredentialRefusal` gains `'throttled'`: a `switch` over it that is exhaustive stops compiling until it handles it. Six new compile-time refusals (137 in all). This corrects 0.13.0's note that nothing counts failed passwords: `signIn` now counts them per login, and the passwords guide says so; a limiter per client is still yours. `@nxgt/janus-hono`: `bodyOf()` answers a throttled refusal `{ code, retryAfter }` and `janusErrors()` adds a `Retry-After` header. `@nxgt/janus-graphql`: `janusGraphQLError()` puts `retryAfter` in `extensions` and a `Retry-After` header in `extensions.http.headers`. `@nxgt/janus-telemetry`: a throttled sign-in is a `janus.signIn.throttled` warning with `janus.signIn.retryAfter`, instead of `janus.signIn.refused`.

### Patch Changes

- Updated dependencies [[`f171ae3`](https://github.com/softistx/nxgt-janus/commit/f171ae3abed8780e9cf61999daf48a3d2cd192ef), [`b3c2487`](https://github.com/softistx/nxgt-janus/commit/b3c248732df07bac2d5ca4e8d218092b491b7b10)]:
  - @nxgt/janus@0.14.0

## 0.4.1

### Patch Changes

- [#165](https://github.com/softistx/nxgt-janus/pull/165) [`3e21695`](https://github.com/softistx/nxgt-janus/commit/3e2169510f2c056f8801470625144aff0d622a2d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `janusErrors({ report })` now warns when `report` answers a promise-like that is not a native `Promise` and rejects — a logger's own thenable — as it already did for a native promise; the 503 is sent all the same.

- [#164](https://github.com/softistx/nxgt-janus/pull/164) [`1007c85`](https://github.com/softistx/nxgt-janus/commit/1007c857fd445620dedb05a59001a7161b0a833c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the sign-in route (the routes guide of `@nxgt/janus-hono`) and a sign-in mutation (the errors guide of `@nxgt/janus-graphql`) say to rate-limit password guesses per login and per client, with an example — `@nxgt/janus` counts no failed password.
- Updated dependencies [[`fac44ba`](https://github.com/softistx/nxgt-janus/commit/fac44baa935d90c451d05b942c8158606da2f1b2)]:
  - @nxgt/janus@0.13.0

## 0.4.0

### Minor Changes

- [#158](https://github.com/softistx/nxgt-janus/pull/158) [`f8d73c6`](https://github.com/softistx/nxgt-janus/commit/f8d73c6c631eeaf2b4910771f73e43c0ad95e690) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `fresh(maxAge, { clock? })`: a middleware, behind `session(auth)`, that lets a route run only for a session that proved who it is less than `maxAge` ago — signed in, or confirmed since by `auth.stepUp.confirm`. An older one throws `STEP_UP_REQUIRED`, which `janusErrors()` answers 403 with `{ code: 'STEP_UP_REQUIRED' }`; an anonymous request is answered 401. A `maxAge` that is not a duration is a `TypeError` when the app is wired. Needs `@nxgt/janus` 0.12.

### Patch Changes

- Updated dependencies [[`87852d5`](https://github.com/softistx/nxgt-janus/commit/87852d5652adcc9a980d9a5f700d27defadffcd7), [`1c7d59e`](https://github.com/softistx/nxgt-janus/commit/1c7d59eb7e74ee6e10c662af90fbd097a4132199)]:
  - @nxgt/janus@0.12.0

## 0.3.6

### Patch Changes

- [#151](https://github.com/softistx/nxgt-janus/pull/151) [`f5b69f7`](https://github.com/softistx/nxgt-janus/commit/f5b69f7dffc529736727331e6ef66c61dc7f309e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the README's API table names the six exported types it left out — `JanusErrorsOptions`, `Bindable`, `Bound`, `BoundAuth`, `BoundSession` and `BoundPermission` — and the README and the routes guide show typing a wrapper around `janusErrors()` and passing a `bindJanus()` result to a module of routes.
- Updated dependencies [[`9e4bbf5`](https://github.com/softistx/nxgt-janus/commit/9e4bbf53891d98be7291f2e7589a5451903bfa73)]:
  - @nxgt/janus@0.11.0

## 0.3.5

### Patch Changes

- [#147](https://github.com/softistx/nxgt-janus/pull/147) [`420936d`](https://github.com/softistx/nxgt-janus/commit/420936d0511fe8e36f26ec7ce0b99f0a8dfef774) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `statusOf(code)` now answers `@nxgt/janus`'s own `statusOf`, still typed as Hono's `ContentfulStatusCode`, instead of a copy of the table. Every code answers the status it answered before.

- [#146](https://github.com/softistx/nxgt-janus/pull/146) [`170332b`](https://github.com/softistx/nxgt-janus/commit/170332bb054a1ac411d404473cae5863c8a12f60) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the routes guide shows the recovery codes of `@nxgt/janus` 0.10 — the activation route answering the codes once, a route regenerating them on a fresh code from the app, and a sign-in route redeeming the challenge with a recovery code, which `janusErrors()` answers as `confirm`'s, plus `VERSION_CONFLICT` (409) for a code used twice at once.

- [#149](https://github.com/softistx/nxgt-janus/pull/149) [`6909262`](https://github.com/softistx/nxgt-janus/commit/690926259f8452ff500f5cf8065302eda2373e0d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the regenerate route needs no limiter of its own any more — `@nxgt/janus` counts five attempts per user per 15-minute window, and `janusErrors()` answers a wrong code `401 {"code":"CODE_INVALID","attemptsLeft":<n>}`, with `attemptsLeft: 0` once the window is spent.
- Updated dependencies [[`af8bf10`](https://github.com/softistx/nxgt-janus/commit/af8bf104d671f17a843d672ae86ae9ddad2559fb), [`7a419b9`](https://github.com/softistx/nxgt-janus/commit/7a419b9989de593b354dbf1ffdf6791202be6c0b), [`0789c39`](https://github.com/softistx/nxgt-janus/commit/0789c39bcc86f0b14738032020254b2d9465da0f), [`c9bcfe0`](https://github.com/softistx/nxgt-janus/commit/c9bcfe0ff6eff1347f6116a773be2df9d3893fa6)]:
  - @nxgt/janus@0.10.0

## 0.3.4

### Patch Changes

- Updated dependencies [[`0be654f`](https://github.com/softistx/nxgt-janus/commit/0be654f2fb2d02186cf68cab070d59b8b039d129)]:
  - @nxgt/janus@0.9.0

## 0.3.3

### Patch Changes

- Updated dependencies [[`206c2f0`](https://github.com/softistx/nxgt-janus/commit/206c2f0a2c496b964199a9f3cce5fb9d379cb1a2)]:
  - @nxgt/janus@0.8.0

## 0.3.2

### Patch Changes

- Updated dependencies [[`9061454`](https://github.com/softistx/nxgt-janus/commit/9061454e31b6a96097bf44467f99e67c32c86c0f)]:
  - @nxgt/janus@0.7.0

## 0.3.1

### Patch Changes

- [#64](https://github.com/softistx/nxgt-janus/pull/64) [`6e06d6f`](https://github.com/softistx/nxgt-janus/commit/6e06d6f918044454f1ea8144b1909c1be57e7579) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Sign in with a code sent by e-mail, with no password needed.
  
  - `auth.<type>.signInCode.request(email)` answers `{ code, challenge, email, expiresAt, user }`. It answers `null` when nobody holds that e-mail or the user is inactive, and never says which. Send `code` by e-mail, and keep `challenge` with the visitor.
  - `auth.<type>.signInCode.confirm(challenge, code)` checks the code, marks the e-mail verified and signs the user in. A user with an active second factor is still asked for it.
  - The code is six digits and lives ten minutes (`tokens.signInCode`). It takes five attempts, counted by the store before the code is compared. Only its hash is stored, keyed by the challenge.
  - **Rate-limit `request` per e-mail and per client.** Every call issues a new challenge with five attempts of its own, so the attempts bound one challenge, not one account.
  - It exists on every user type with an e-mail, including one without a password.
  - **janus-telemetry:** a new `janus.signInCode.sent` event. A sign-in by code is a `janus.signIn` event with `janus.signIn.code: true`, and a refused code is a `janus.signIn.refused` warning, marked the same way. Neither the code nor the challenge is ever written.
  - **janus-hono:** the routes guide shows a sign-in by code.
- Updated dependencies [[`6e06d6f`](https://github.com/softistx/nxgt-janus/commit/6e06d6f918044454f1ea8144b1909c1be57e7579)]:
  - @nxgt/janus@0.6.0

## 0.3.0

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

## 0.2.2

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

- Updated dependencies [[`db8bcaf`](https://github.com/softistx/nxgt-janus/commit/db8bcafb4284fda9a6609207658e17f80c16a5aa), [`67106ed`](https://github.com/softistx/nxgt-janus/commit/67106ed205eaa8725e18b08f928288ff03d867a0), [`579ff03`](https://github.com/softistx/nxgt-janus/commit/579ff03d84809d7f1e1bf8f4c32ce5fe76b0aa9a), [`506075f`](https://github.com/softistx/nxgt-janus/commit/506075ff9eb11f7bb49bcde5cfd5dfe2ddf11e5d)]:
  - @nxgt/janus@0.2.0

## 0.1.0

### Minor Changes

- [#38](https://github.com/softistx/nxgt-janus/pull/38) [`9f75a58`](https://github.com/softistx/nxgt-janus/commit/9f75a58767ed5d6a1b7eaeee6f0b732c5c287a19) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The first release: `@nxgt/janus` in a Hono app. `session()` sets the signed-in user on every request and sends a renewed cookie again; `sendSession` and `signOut` set and clear the cookie; `permission()` guards a route with a permission of the model and hands it the loaded object, with `byParam` as its loader; `provide()` puts the instances on the context; `janusErrors()` answers every error with its status — an outage as 503, never 401 or 403; `bindJanus()` binds them all to the instances once.

### Patch Changes

- Updated dependencies [[`fe5bbfd`](https://github.com/softistx/nxgt-janus/commit/fe5bbfd26bad216941d8743541f579ea485d81b1), [`cfe8524`](https://github.com/softistx/nxgt-janus/commit/cfe8524656fecbc21ec52f7f3a2703ed17f92bbb), [`4d9ed5f`](https://github.com/softistx/nxgt-janus/commit/4d9ed5f2045efa4f6b0bd2ef09082f3f885eace1)]:
  - @nxgt/janus@0.1.3
