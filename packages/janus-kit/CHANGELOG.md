# @nxgt/janus-kit

## 0.9.4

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
  - @softistx/janus-drizzle@0.33.1
  - @softistx/janus-mongo@0.40.1
  - @softistx/janus-redis@0.11.24
  - @softistx/janus-telemetry@0.23.12

## 0.9.3

### Patch Changes

- Updated dependencies [[`7826cf6`](https://github.com/softistx/janus/commit/7826cf6131936746538ae9ee5356f84627a420b6), [`7826cf6`](https://github.com/softistx/janus/commit/7826cf6131936746538ae9ee5356f84627a420b6)]:
  - @softistx/janus-drizzle@0.33.0
  - @softistx/janus@0.102.0
  - @softistx/janus-mongo@0.40.0
  - @softistx/janus-redis@0.11.23
  - @softistx/janus-telemetry@0.23.11

## 0.9.2

### Patch Changes

- Updated dependencies [[`6337a68`](https://github.com/softistx/janus/commit/6337a68c1ef81392be40f30f8d73f2c866ebe275)]:
  - @softistx/janus@0.101.0
  - @softistx/janus-drizzle@0.32.3
  - @softistx/janus-mongo@0.39.2
  - @softistx/janus-redis@0.11.22
  - @softistx/janus-telemetry@0.23.10

## 0.9.1

### Patch Changes

- Updated dependencies [[`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4), [`c21041b`](https://github.com/softistx/janus/commit/c21041b5fd4f89cefd81d4e20ead7445d014658f), [`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4)]:
  - @softistx/janus@0.100.0
  - @softistx/janus-drizzle@0.32.2
  - @softistx/janus-mongo@0.39.1
  - @softistx/janus-redis@0.11.21
  - @softistx/janus-telemetry@0.23.9

## 0.9.0

### Minor Changes

- [#1214](https://github.com/softistx/janus/pull/1214) [`cd3e22d`](https://github.com/softistx/janus/commit/cd3e22d014711cfd7c27f4c52bce1f74dbd71dce) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The `@softistx/mongo` peer floor rises from 0.27.0 to 0.30.1 (peer
  `>=0.30.1 <1`): 0.30.1 is the oldest version registry.npmjs.org holds, so no
  older one could be installed or tested. Upgrade `@softistx/mongo` to 0.30.1 or
  later. No code changes.

### Patch Changes

- Updated dependencies [[`cd3e22d`](https://github.com/softistx/janus/commit/cd3e22d014711cfd7c27f4c52bce1f74dbd71dce)]:
  - @softistx/janus-mongo@0.39.0

## 0.8.0

### Minor Changes

- [`0ec4175`](https://github.com/softistx/janus/commit/0ec417594f4a9b8b2531472aec58ada2c4517a44) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept the MongoDB Node driver 8: the `mongodb` peer is now `>=7.0.0 <9`.
  Driver 7 keeps working.
  
  Driver 8 needs `@softistx/mongo` 0.36.0 or later, the first version that accepts
  it, and Node 22.24 or later. Two things change for your own code on driver 8:
  `bson` 7 values are rejected with `BSONVersionError`, so import `ObjectId` and
  the like from `mongodb`; and `createIndexes` sends every index option to the
  server, so a misspelt one in your own `defineCollection` indexes, ignored
  before, is now refused.

### Patch Changes

- Updated dependencies [[`0ec4175`](https://github.com/softistx/janus/commit/0ec417594f4a9b8b2531472aec58ada2c4517a44)]:
  - @softistx/janus-mongo@0.38.0

## 0.7.17

### Patch Changes

- Updated dependencies [[`d1098c5`](https://github.com/softistx/janus/commit/d1098c5b860144048da22348c8c6418471589cbe)]:
  - @softistx/janus@0.99.0
  - @softistx/janus-drizzle@0.32.1
  - @softistx/janus-mongo@0.37.1
  - @softistx/janus-redis@0.11.20
  - @softistx/janus-telemetry@0.23.8

## 0.7.16

### Patch Changes

- Updated dependencies [[`7ec09fd`](https://github.com/softistx/janus/commit/7ec09fdf2c5185b3bead8cd39e62e6cccb92ab0b)]:
  - @softistx/janus@0.98.0
  - @softistx/janus-mongo@0.37.0
  - @softistx/janus-drizzle@0.32.0
  - @softistx/janus-redis@0.11.19
  - @softistx/janus-telemetry@0.23.7

## 0.7.15

### Patch Changes

- Updated dependencies [[`74f98cf`](https://github.com/softistx/janus/commit/74f98cf79fdb520f63a059da512f4925d441dcbb)]:
  - @softistx/janus@0.97.0
  - @softistx/janus-drizzle@0.31.5
  - @softistx/janus-mongo@0.36.5
  - @softistx/janus-redis@0.11.18
  - @softistx/janus-telemetry@0.23.6

## 0.7.14

### Patch Changes

- Updated dependencies [[`90870e6`](https://github.com/softistx/janus/commit/90870e6d47f9334ce27c5b7c407602d53cb65c07)]:
  - @softistx/janus@0.96.0
  - @softistx/janus-drizzle@0.31.4
  - @softistx/janus-mongo@0.36.4
  - @softistx/janus-redis@0.11.17
  - @softistx/janus-telemetry@0.23.5

## 0.7.13

### Patch Changes

- Updated dependencies [[`29e44f7`](https://github.com/softistx/janus/commit/29e44f71f553cc20abad0dbe3f220f59b444972c)]:
  - @softistx/janus@0.95.0
  - @softistx/janus-drizzle@0.31.3
  - @softistx/janus-mongo@0.36.3
  - @softistx/janus-redis@0.11.16
  - @softistx/janus-telemetry@0.23.4

## 0.7.12

### Patch Changes

- Updated dependencies [[`5fca848`](https://github.com/softistx/janus/commit/5fca848ff32dddf86d5114b60994505676399d0d)]:
  - @softistx/janus@0.94.0
  - @softistx/janus-mongo@0.36.2
  - @softistx/janus-redis@0.11.15
  - @softistx/janus-drizzle@0.31.2
  - @softistx/janus-telemetry@0.23.3

## 0.7.11

### Patch Changes

- Updated dependencies [[`73fd292`](https://github.com/softistx/janus/commit/73fd29213c5ec8366a2be61be78f94ebf54ba590)]:
  - @softistx/janus@0.93.0
  - @softistx/janus-drizzle@0.31.1
  - @softistx/janus-mongo@0.36.1
  - @softistx/janus-redis@0.11.14
  - @softistx/janus-telemetry@0.23.2

## 0.7.10

### Patch Changes

- Updated dependencies [[`398b5a1`](https://github.com/softistx/janus/commit/398b5a1c5091f34be5b6beca8910e500260a9ee6)]:
  - @softistx/janus@0.92.0
  - @softistx/janus-mongo@0.36.0
  - @softistx/janus-drizzle@0.31.0
  - @softistx/janus-redis@0.11.13
  - @softistx/janus-telemetry@0.23.1

## 0.7.9

### Patch Changes

- Updated dependencies [[`5b47c71`](https://github.com/softistx/janus/commit/5b47c7108c65775256178c22e9d3b08033bb2968)]:
  - @softistx/janus@0.91.0
  - @softistx/janus-telemetry@0.23.0
  - @softistx/janus-drizzle@0.30.9
  - @softistx/janus-mongo@0.35.9
  - @softistx/janus-redis@0.11.12

## 0.7.8

### Patch Changes

- Updated dependencies [[`b834a9f`](https://github.com/softistx/janus/commit/b834a9f76d7e7dc406b0c363ad18aa9ce0ae481a)]:
  - @softistx/janus@0.90.0
  - @softistx/janus-drizzle@0.30.8
  - @softistx/janus-mongo@0.35.8
  - @softistx/janus-redis@0.11.11
  - @softistx/janus-telemetry@0.22.7

## 0.7.7

### Patch Changes

- [#1132](https://github.com/softistx/janus/pull/1132) [`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Publish on npmjs with public access: no token or scope mapping is needed to install. The published tarballs no longer carry the declaration files of the conformance fixtures.
- Updated dependencies [[`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549)]:
  - @softistx/janus@0.89.3
  - @softistx/janus-drizzle@0.30.7
  - @softistx/janus-mongo@0.35.7
  - @softistx/janus-redis@0.11.10
  - @softistx/janus-telemetry@0.22.6

## 0.7.6

### Patch Changes

- Updated dependencies [[`55e35a3`](https://github.com/softistx/janus/commit/55e35a3acdac04142a0892775adf6fadbe90894e)]:
  - @softistx/janus@0.89.0
  - @softistx/janus-drizzle@0.30.6
  - @softistx/janus-mongo@0.35.6
  - @softistx/janus-redis@0.11.9
  - @softistx/janus-telemetry@0.22.5

## 0.7.5

### Patch Changes

- Updated dependencies [[`3c3a6a8`](https://github.com/softistx/janus/commit/3c3a6a8760f7f46293a28bd19dce4f41201c0b28)]:
  - @softistx/janus@0.88.0
  - @softistx/janus-drizzle@0.30.5
  - @softistx/janus-mongo@0.35.5
  - @softistx/janus-redis@0.11.8
  - @softistx/janus-telemetry@0.22.4

## 0.7.4

### Patch Changes

- Updated dependencies [[`a729972`](https://github.com/softistx/janus/commit/a729972295c2a399ddade144c9ef16da89fbf82b)]:
  - @softistx/janus@0.87.0
  - @softistx/janus-drizzle@0.30.4
  - @softistx/janus-mongo@0.35.4
  - @softistx/janus-redis@0.11.7
  - @softistx/janus-telemetry@0.22.3

## 0.7.3

### Patch Changes

- Updated dependencies [[`314f05c`](https://github.com/softistx/janus/commit/314f05cdddd0365c8469d488bbd0f6767d60a5e8)]:
  - @softistx/janus@0.86.0
  - @softistx/janus-drizzle@0.30.3
  - @softistx/janus-mongo@0.35.3
  - @softistx/janus-redis@0.11.6
  - @softistx/janus-telemetry@0.22.2

## 0.7.2

### Patch Changes

- Updated dependencies [[`850d308`](https://github.com/softistx/janus/commit/850d308eb6c1ca3843321b53b2ee3a2743decd8b)]:
  - @softistx/janus@0.85.0
  - @softistx/janus-drizzle@0.30.2
  - @softistx/janus-mongo@0.35.2
  - @softistx/janus-redis@0.11.5
  - @softistx/janus-telemetry@0.22.1

## 0.7.1

### Patch Changes

- Updated dependencies [[`6865ebb`](https://github.com/softistx/janus/commit/6865ebb0cbbd7145a25cac65b21016507b2a4f6a), [`6865ebb`](https://github.com/softistx/janus/commit/6865ebb0cbbd7145a25cac65b21016507b2a4f6a)]:
  - @softistx/janus-telemetry@0.22.0
  - @softistx/janus@0.84.0
  - @softistx/janus-drizzle@0.30.1
  - @softistx/janus-mongo@0.35.1
  - @softistx/janus-redis@0.11.4

## 0.7.0

### Minor Changes

- [#1072](https://github.com/softistx/janus/pull/1072) [`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Edit and replace a service key without losing its owner's integrations. `apiKeys.updateOwned(current, owner, id, { name?, scopes?, details? })` changes a standing service key, token and expiry kept. `apiKeys.rotateOwned(current, owner, id, { lifetime, grace?, name?, scopes?, details? })` inserts a new key (the overrides apply to it only) and ends the old one: at once for `grace` `0` or absent, otherwise at the earlier of its expiry and now plus `grace`, with the new key's id in the old key's `replacedBy`. A key in grace still counts against `service.maxActive` (the key being rotated excepted, so live tokens stay at most `maxActive` plus one), and a new `service.maxGrace` (default `'7d'`) caps `grace`, a longer one being refused `API_KEY_INVALID` with `field: 'grace'`; a replaced key is not in `expiring`. An edit cannot land on a replaced key: `updateApiKey` answers `null` for one. A new 409 `API_KEY_NOT_STANDING` answers a key that is revoked, lapsed or already replaced, and two concurrent rotations of one key leave one winner. Both calls need the new optional store capability `updateApiKey` (`ApiKeyUpdateMethods`), with `update` conformance cases and `ApiKeyStoreCapabilities.update`; the memory and MongoDB stores have it, and `@softistx/janus-kit`'s `KitApiKeyStore` includes it. `@softistx/janus-drizzle` stores it in a new nullable `replaced_by` column: run `alter table api_keys add column replaced_by text collate "C";` (see its migration guide). `@softistx/janus-hono`, `@softistx/janus-graphql` and `@softistx/janus-telemetry` know the new error code. The `createService`, `updateOwned` and `rotateOwned` messages now name their own call. User keys are not covered yet.

### Patch Changes

- Updated dependencies [[`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188)]:
  - @softistx/janus@0.83.0
  - @softistx/janus-mongo@0.35.0
  - @softistx/janus-drizzle@0.30.0
  - @softistx/janus-telemetry@0.21.1
  - @softistx/janus-redis@0.11.3

## 0.6.24

### Patch Changes

- Updated dependencies [[`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a), [`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a), [`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a)]:
  - @softistx/janus-telemetry@0.21.0
  - @softistx/janus-drizzle@0.29.0
  - @softistx/janus-mongo@0.34.0
  - @softistx/janus@0.82.0
  - @softistx/janus-redis@0.11.2

## 0.6.23

### Patch Changes

- Updated dependencies [[`85d4a44`](https://github.com/softistx/janus/commit/85d4a4466a67c3368acced541af9113d0d4fbc8e)]:
  - @softistx/janus@0.81.0
  - @softistx/janus-drizzle@0.28.1
  - @softistx/janus-mongo@0.33.1
  - @softistx/janus-redis@0.11.1
  - @softistx/janus-telemetry@0.20.2

## 0.6.22

### Patch Changes

- Updated dependencies [[`2b0dbe9`](https://github.com/softistx/nxgt-janus/commit/2b0dbe96c81b1f88e74588a84e65c45b3d9577fb)]:
  - @softistx/janus@0.80.0
  - @softistx/janus-mongo@0.33.0
  - @softistx/janus-drizzle@0.28.0
  - @softistx/janus-redis@0.11.0
  - @softistx/janus-telemetry@0.20.1

## 0.6.21

### Patch Changes

- Updated dependencies [[`4fb5bcf`](https://github.com/softistx/nxgt-janus/commit/4fb5bcfb214d04e3c19abc7c28b5fb67ca29bf5d)]:
  - @softistx/janus@0.79.0
  - @softistx/janus-telemetry@0.20.0
  - @softistx/janus-drizzle@0.27.1
  - @softistx/janus-mongo@0.32.1
  - @softistx/janus-redis@0.10.9

## 0.6.20

### Patch Changes

- Updated dependencies [[`d28753d`](https://github.com/softistx/nxgt-janus/commit/d28753ddf3def371d68e660b06e0f88c52f147c3), [`84c83a9`](https://github.com/softistx/nxgt-janus/commit/84c83a9f1c169584b378ec62ba26331911ca0306)]:
  - @softistx/janus@0.78.0
  - @softistx/janus-mongo@0.32.0
  - @softistx/janus-drizzle@0.27.0
  - @softistx/janus-telemetry@0.19.9
  - @softistx/janus-redis@0.10.8

## 0.6.19

### Patch Changes

- Updated dependencies [[`43fea1d`](https://github.com/softistx/nxgt-janus/commit/43fea1d89aee68d530ec6dcfbca467f43111e8aa)]:
  - @softistx/janus@0.77.0
  - @softistx/janus-drizzle@0.26.3
  - @softistx/janus-mongo@0.31.3
  - @softistx/janus-redis@0.10.7
  - @softistx/janus-telemetry@0.19.8

## 0.6.18

### Patch Changes

- Updated dependencies [[`6c8f694`](https://github.com/softistx/nxgt-janus/commit/6c8f694068c68f763329089fb7b35f5a506da395), [`4729f1c`](https://github.com/softistx/nxgt-janus/commit/4729f1c5e7ad4844c10dfd4564cbfbf3fe1d96e7)]:
  - @softistx/janus@0.76.0
  - @softistx/janus-telemetry@0.19.7
  - @softistx/janus-drizzle@0.26.2
  - @softistx/janus-mongo@0.31.2
  - @softistx/janus-redis@0.10.6

## 0.6.17

### Patch Changes

- Updated dependencies [[`49dcac4`](https://github.com/softistx/nxgt-janus/commit/49dcac49cdb8bfb3202f7390faf7e763bc927765), [`894273f`](https://github.com/softistx/nxgt-janus/commit/894273ff1f6883a2e75531146eeb1ed147fee420)]:
  - @softistx/janus@0.75.0
  - @softistx/janus-drizzle@0.26.1
  - @softistx/janus-mongo@0.31.1
  - @softistx/janus-redis@0.10.5
  - @softistx/janus-telemetry@0.19.6

## 0.6.16

### Patch Changes

- Updated dependencies [[`554b1de`](https://github.com/softistx/nxgt-janus/commit/554b1de85689324f39aeb35929ea080fe82016e7)]:
  - @softistx/janus@0.74.0
  - @softistx/janus-mongo@0.31.0
  - @softistx/janus-drizzle@0.26.0
  - @softistx/janus-redis@0.10.4
  - @softistx/janus-telemetry@0.19.5

## 0.6.15

### Patch Changes

- [#939](https://github.com/softistx/nxgt-janus/pull/939) [`047ebb0`](https://github.com/softistx/nxgt-janus/commit/047ebb044793b1f86a99311a1437ed4db4f52995) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `connectKit` passes `@softistx/mongo` 0.30's `UriConflictError` (`URI_CONFLICT`, a URL already connected with other options) through unchanged, as it did the earlier `TypeError`, instead of reporting it as "MongoDB did not answer".

- [#935](https://github.com/softistx/nxgt-janus/pull/935) [`d116dec`](https://github.com/softistx/nxgt-janus/commit/d116decfbb9d431e459e008cca9a8cc6add09ae6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - publish to registry.npmjs.org, public; README install section
- Updated dependencies [[`d116dec`](https://github.com/softistx/nxgt-janus/commit/d116decfbb9d431e459e008cca9a8cc6add09ae6), [`22938c0`](https://github.com/softistx/nxgt-janus/commit/22938c0fdcbe3e90c6f8e8ae5e8efa4d38e970fd)]:
  - @softistx/janus-drizzle@0.25.3
  - @softistx/janus-mongo@0.30.3
  - @softistx/janus-redis@0.10.3
  - @softistx/janus-telemetry@0.19.4
  - @softistx/janus@0.73.1

## 0.6.14

### Patch Changes

- [#932](https://github.com/softistx/nxgt-janus/pull/932) [`6f2811a`](https://github.com/softistx/nxgt-janus/commit/6f2811a1d0033e7787b8eff67b0f4dec4cc93176) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `connectKit` passes `@softistx/redis` 0.24's `URI_CONFLICT` refusal (a URL already connected with other options) through unchanged, as it did the earlier `TypeError`, instead of reporting it as "Redis did not answer".

## 0.6.13

### Patch Changes

- Updated dependencies [[`c08989d`](https://github.com/softistx/nxgt-janus/commit/c08989dc80995a42b037c17f5273c29970370b6a)]:
  - @softistx/janus@0.73.0
  - @softistx/janus-drizzle@0.25.2
  - @softistx/janus-mongo@0.30.2
  - @softistx/janus-redis@0.10.2
  - @softistx/janus-telemetry@0.19.3

## 0.6.12

### Patch Changes

- Updated dependencies [[`484100e`](https://github.com/softistx/nxgt-janus/commit/484100eb5b6fd10fc3b7f3278caf9bdf6bf2072b)]:
  - @softistx/janus@0.72.0
  - @softistx/janus-drizzle@0.25.1
  - @softistx/janus-mongo@0.30.1
  - @softistx/janus-redis@0.10.1
  - @softistx/janus-telemetry@0.19.2

## 0.6.11

### Patch Changes

- Updated dependencies [[`ff9d162`](https://github.com/softistx/nxgt-janus/commit/ff9d162c77b0be6c6703a0ea6d3c156f54692782)]:
  - @softistx/janus@0.71.0
  - @softistx/janus-mongo@0.30.0
  - @softistx/janus-redis@0.10.0
  - @softistx/janus-drizzle@0.25.0
  - @softistx/janus-telemetry@0.19.1

## 0.6.10

### Patch Changes

- Updated dependencies [[`fc6a247`](https://github.com/softistx/nxgt-janus/commit/fc6a24794c31ad9037ce8996d1eb6e17d7e52218), [`ad06585`](https://github.com/softistx/nxgt-janus/commit/ad065854fcc729167fa7c4cf93df17ca6d41d17e)]:
  - @softistx/janus@0.70.0
  - @softistx/janus-telemetry@0.19.0
  - @softistx/janus-drizzle@0.24.4
  - @softistx/janus-mongo@0.29.4
  - @softistx/janus-redis@0.9.12

## 0.6.9

### Patch Changes

- Updated dependencies [[`66fcbe0`](https://github.com/softistx/nxgt-janus/commit/66fcbe0600adb3dbb3715a0a17ec89fa657f7936), [`a0a10a3`](https://github.com/softistx/nxgt-janus/commit/a0a10a30779d32a43f1a3cdcf5c1e67c67ba1694), [`9dbdfd5`](https://github.com/softistx/nxgt-janus/commit/9dbdfd588b80ec5c2d6172284cc6551ec617dfb0)]:
  - @softistx/janus@0.69.0
  - @softistx/janus-telemetry@0.18.10
  - @softistx/janus-drizzle@0.24.3
  - @softistx/janus-mongo@0.29.3
  - @softistx/janus-redis@0.9.11

## 0.6.8

### Patch Changes

- Updated dependencies [[`d521348`](https://github.com/softistx/nxgt-janus/commit/d521348143c93d2dea80dc115adfb640baf5278a)]:
  - @softistx/janus@0.68.0
  - @softistx/janus-drizzle@0.24.2
  - @softistx/janus-mongo@0.29.2
  - @softistx/janus-redis@0.9.10
  - @softistx/janus-telemetry@0.18.9

## 0.6.7

### Patch Changes

- Updated dependencies [[`3cd8a84`](https://github.com/softistx/nxgt-janus/commit/3cd8a8462932b8a4015886bcb54c9289b74bc62e)]:
  - @softistx/janus@0.67.0
  - @softistx/janus-drizzle@0.24.1
  - @softistx/janus-mongo@0.29.1
  - @softistx/janus-redis@0.9.9
  - @softistx/janus-telemetry@0.18.8

## 0.6.6

### Patch Changes

- Updated dependencies [[`32d6288`](https://github.com/softistx/nxgt-janus/commit/32d6288c7538d9716d630f66fb84e63ce8dea046)]:
  - @softistx/janus@0.66.0
  - @softistx/janus-mongo@0.29.0
  - @softistx/janus-drizzle@0.24.0
  - @softistx/janus-redis@0.9.8
  - @softistx/janus-telemetry@0.18.7

## 0.6.5

### Patch Changes

- Updated dependencies [[`ef1688a`](https://github.com/softistx/nxgt-janus/commit/ef1688add10a3bbdaf08955ccd3ff14fefb53f75), [`8df5702`](https://github.com/softistx/nxgt-janus/commit/8df570286ff6b872b447cd623da576f9e423c409)]:
  - @softistx/janus-mongo@0.28.3
  - @softistx/janus@0.65.0
  - @softistx/janus-drizzle@0.23.3
  - @softistx/janus-redis@0.9.7
  - @softistx/janus-telemetry@0.18.6

## 0.6.4

### Patch Changes

- Updated dependencies [[`a7722d0`](https://github.com/softistx/nxgt-janus/commit/a7722d0c785e9f3f8cff4fa6d3549ad3d893f1b8)]:
  - @softistx/janus@0.64.0
  - @softistx/janus-drizzle@0.23.1
  - @softistx/janus-mongo@0.28.1
  - @softistx/janus-redis@0.9.6
  - @softistx/janus-telemetry@0.18.4

## 0.6.3

### Patch Changes

- [#768](https://github.com/softistx/nxgt-janus/pull/768) [`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `KitApiKeyStore` includes `ApiKeyUserBoundMethods`: the store the kit builds
  with `apiKeys: true` has the `userBound` capability.
- Updated dependencies [[`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c), [`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c), [`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c)]:
  - @softistx/janus-drizzle@0.23.0
  - @softistx/janus-mongo@0.28.0
  - @softistx/janus@0.63.0
  - @softistx/janus-redis@0.9.5
  - @softistx/janus-telemetry@0.18.3

## 0.6.2

### Patch Changes

- Updated dependencies [[`65505b7`](https://github.com/softistx/nxgt-janus/commit/65505b7a1d060365bb970d0114893c2989f71539)]:
  - @softistx/janus@0.62.0
  - @softistx/janus-drizzle@0.22.2
  - @softistx/janus-mongo@0.27.3
  - @softistx/janus-redis@0.9.4
  - @softistx/janus-telemetry@0.18.2

## 0.6.1

### Patch Changes

- [#759](https://github.com/softistx/nxgt-janus/pull/759) [`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Install from npm.softistx.com; published to npm.softistx.com and GitHub Packages.
- Updated dependencies [[`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659)]:
  - @softistx/janus@0.61.1
  - @softistx/janus-drizzle@0.22.1
  - @softistx/janus-mongo@0.27.2
  - @softistx/janus-redis@0.9.3
  - @softistx/janus-telemetry@0.18.1

## 0.6.0

### Minor Changes

- [#749](https://github.com/softistx/nxgt-janus/pull/749) [`50a5972`](https://github.com/softistx/nxgt-janus/commit/50a597260ac2d39a9dd1f14649980d9701c65e42) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `apiKeys: true` opts in to API keys, on `/drizzle` and `/mongo` alike. With it, `connectKit` checks the `api_keys` table (PostgreSQL; `postgres.tables` must define `apiKeys`, else `defineConfig` throws a `TypeError`) or the `apiKeys` collection and its indexes (MongoDB, `syncMongoApiKeys`), and hands `auth` the store as `adapters.apiKeyStore`, for `janus({ ...adapters, apiKeys: { store: adapters.apiKeyStore, prefix, lifetimes } })`. Without it nothing API-key related is checked, created or required, and `adapters` has no `apiKeyStore`. `defineConfig`, `connectKit`, `KitConfig` and `SharedConfig` gain a third type parameter that follows the option; new type `KitApiKeyStore`.

### Patch Changes

- Updated dependencies [[`bf857ba`](https://github.com/softistx/nxgt-janus/commit/bf857ba7e89d42553d095c16f3c46743e3dd597f), [`5baf7c9`](https://github.com/softistx/nxgt-janus/commit/5baf7c9d6873a853350b447c2f2c24eb0fd66839), [`9e6f31f`](https://github.com/softistx/nxgt-janus/commit/9e6f31fcec4d43456aaa3b4031b485f1480b89aa)]:
  - @softistx/janus@0.61.0
  - @softistx/janus-drizzle@0.22.0
  - @softistx/janus-telemetry@0.18.0
  - @softistx/janus-mongo@0.27.1
  - @softistx/janus-redis@0.9.2

## 0.5.19

### Patch Changes

- Updated dependencies [[`7b318e2`](https://github.com/softistx/nxgt-janus/commit/7b318e2aa685e147cf2b03fc23b7a5e9ea0077f7), [`6b0e8d1`](https://github.com/softistx/nxgt-janus/commit/6b0e8d1437134794e053b6297f68e344f8c85e62)]:
  - @softistx/janus@0.60.0
  - @softistx/janus-mongo@0.27.0
  - @softistx/janus-drizzle@0.21.1
  - @softistx/janus-redis@0.9.1
  - @softistx/janus-telemetry@0.17.22

## 0.5.18

### Patch Changes

- Updated dependencies [[`6526e13`](https://github.com/softistx/nxgt-janus/commit/6526e135ca4983c0e4eeffba8b3ad61a49bd86f2), [`75c2914`](https://github.com/softistx/nxgt-janus/commit/75c2914b4385713063ccbe46d2281428277205b2), [`0f3f0e5`](https://github.com/softistx/nxgt-janus/commit/0f3f0e5816dc7dfce8d148f0dfaeced5f32b8160)]:
  - @softistx/janus@0.59.0
  - @softistx/janus-mongo@0.26.0
  - @softistx/janus-drizzle@0.21.0
  - @softistx/janus-redis@0.9.0
  - @softistx/janus-telemetry@0.17.21

## 0.5.17

### Patch Changes

- Updated dependencies [[`f66c326`](https://github.com/softistx/nxgt-janus/commit/f66c3269bbb684b2b182cd255acfe0fbf86a5017)]:
  - @softistx/janus-mongo@0.25.0

## 0.5.16

### Patch Changes

- Updated dependencies [[`3cc1970`](https://github.com/softistx/nxgt-janus/commit/3cc1970c3c02644557b4c905e324d644aa0df61c)]:
  - @softistx/janus@0.58.0
  - @softistx/janus-telemetry@0.17.20
  - @softistx/janus-drizzle@0.20.1
  - @softistx/janus-mongo@0.24.1
  - @softistx/janus-redis@0.8.1

## 0.5.15

### Patch Changes

- Updated dependencies [[`8422bd9`](https://github.com/softistx/nxgt-janus/commit/8422bd907dc35632bce7486dff8a204ba9296f05), [`c9fb89d`](https://github.com/softistx/nxgt-janus/commit/c9fb89d84a185790f674acc676558d6d1aa2150a)]:
  - @softistx/janus@0.57.0
  - @softistx/janus-mongo@0.24.0
  - @softistx/janus-drizzle@0.20.0
  - @softistx/janus-redis@0.8.0
  - @softistx/janus-telemetry@0.17.19

## 0.5.14

### Patch Changes

- Updated dependencies [[`75c2628`](https://github.com/softistx/nxgt-janus/commit/75c2628a9a00706f857c2b49ab8f22d9bbd24bcf)]:
  - @softistx/janus@0.56.0
  - @softistx/janus-telemetry@0.17.18
  - @softistx/janus-drizzle@0.19.9
  - @softistx/janus-mongo@0.23.4
  - @softistx/janus-redis@0.7.18

## 0.5.13

### Patch Changes

- Updated dependencies [[`6d88c18`](https://github.com/softistx/nxgt-janus/commit/6d88c18990daf2763cd7bfa48a39c8f7ba25f063)]:
  - @softistx/janus@0.55.0
  - @softistx/janus-drizzle@0.19.8
  - @softistx/janus-mongo@0.23.3
  - @softistx/janus-redis@0.7.17
  - @softistx/janus-telemetry@0.17.17

## 0.5.12

### Patch Changes

- Updated dependencies [[`ef5450e`](https://github.com/softistx/nxgt-janus/commit/ef5450eb52ffa159540379cdfb152ab3e775f57a), [`d0f2604`](https://github.com/softistx/nxgt-janus/commit/d0f2604bb71e947bc0612d65a8ed78217c35b74a), [`ef5450e`](https://github.com/softistx/nxgt-janus/commit/ef5450eb52ffa159540379cdfb152ab3e775f57a)]:
  - @softistx/janus-mongo@0.23.2
  - @softistx/janus@0.54.0
  - @softistx/janus-drizzle@0.19.7
  - @softistx/janus-redis@0.7.16
  - @softistx/janus-telemetry@0.17.16

## 0.5.11

### Patch Changes

- Updated dependencies [[`2e43c66`](https://github.com/softistx/nxgt-janus/commit/2e43c66891cbfe6564183c794ec205168e78281b), [`7332dcf`](https://github.com/softistx/nxgt-janus/commit/7332dcf89946f18a7ba6b8cdbfd6cb18d650b28b)]:
  - @softistx/janus@0.53.0
  - @softistx/janus-drizzle@0.19.6
  - @softistx/janus-mongo@0.23.1
  - @softistx/janus-redis@0.7.15
  - @softistx/janus-telemetry@0.17.15

## 0.5.10

### Patch Changes

- Updated dependencies [[`855ea05`](https://github.com/softistx/nxgt-janus/commit/855ea05e434c2361b21b986c88ab779e6375832d), [`51e05e5`](https://github.com/softistx/nxgt-janus/commit/51e05e53789f67ad0b1cccd565e2056134585a78)]:
  - @softistx/janus@0.52.0
  - @softistx/janus-mongo@0.23.0
  - @softistx/janus-drizzle@0.19.5
  - @softistx/janus-redis@0.7.14
  - @softistx/janus-telemetry@0.17.14

## 0.5.9

### Patch Changes

- Updated dependencies [[`43e80ce`](https://github.com/softistx/nxgt-janus/commit/43e80cedb75be2b57ff2b0e22393bf762eeb09eb), [`43e80ce`](https://github.com/softistx/nxgt-janus/commit/43e80cedb75be2b57ff2b0e22393bf762eeb09eb), [`43e80ce`](https://github.com/softistx/nxgt-janus/commit/43e80cedb75be2b57ff2b0e22393bf762eeb09eb)]:
  - @softistx/janus-drizzle@0.19.4
  - @softistx/janus@0.51.0
  - @softistx/janus-mongo@0.22.1
  - @softistx/janus-redis@0.7.13
  - @softistx/janus-telemetry@0.17.13

## 0.5.8

### Patch Changes

- Updated dependencies [[`4d06e5e`](https://github.com/softistx/nxgt-janus/commit/4d06e5e12ec15bc59d7e99b4020593f88dd27ffc), [`4d06e5e`](https://github.com/softistx/nxgt-janus/commit/4d06e5e12ec15bc59d7e99b4020593f88dd27ffc), [`4d06e5e`](https://github.com/softistx/nxgt-janus/commit/4d06e5e12ec15bc59d7e99b4020593f88dd27ffc)]:
  - @softistx/janus-drizzle@0.19.3
  - @softistx/janus@0.50.0
  - @softistx/janus-mongo@0.22.0
  - @softistx/janus-redis@0.7.12
  - @softistx/janus-telemetry@0.17.12

## 0.5.7

### Patch Changes

- Updated dependencies [[`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268), [`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268), [`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268)]:
  - @softistx/janus-drizzle@0.19.2
  - @softistx/janus@0.49.0
  - @softistx/janus-mongo@0.21.2
  - @softistx/janus-redis@0.7.11
  - @softistx/janus-telemetry@0.17.11

## 0.5.6

### Patch Changes

- Updated dependencies [[`55f2f3f`](https://github.com/softistx/nxgt-janus/commit/55f2f3f2a589cf11b25d6af7275e8cee231ea481), [`9570691`](https://github.com/softistx/nxgt-janus/commit/9570691233cf68b3fb986ae52692b7473f5a4ad7)]:
  - @softistx/janus@0.48.0
  - @softistx/janus-telemetry@0.17.10
  - @softistx/janus-drizzle@0.19.1
  - @softistx/janus-mongo@0.21.1
  - @softistx/janus-redis@0.7.10

## 0.5.5

### Patch Changes

- Updated dependencies [[`37df454`](https://github.com/softistx/nxgt-janus/commit/37df454839b3ffb2c35a26e32189720ade4be775), [`2bf2fcb`](https://github.com/softistx/nxgt-janus/commit/2bf2fcbd557caab29ccc716b0efc295e7901a915), [`8e176af`](https://github.com/softistx/nxgt-janus/commit/8e176af2be6e5899efeaff59ba049c81187af9d8), [`6b2b94c`](https://github.com/softistx/nxgt-janus/commit/6b2b94cc4192b875aac437233d5bba05c2eb066e)]:
  - @softistx/janus@0.47.0
  - @softistx/janus-mongo@0.21.0
  - @softistx/janus-drizzle@0.19.0
  - @softistx/janus-redis@0.7.9
  - @softistx/janus-telemetry@0.17.9

## 0.5.4

### Patch Changes

- Updated dependencies [[`fd9bd79`](https://github.com/softistx/nxgt-janus/commit/fd9bd79b0ae1e640d5141bc57e46d57faaea995d)]:
  - @softistx/janus@0.46.0
  - @softistx/janus-mongo@0.20.0
  - @softistx/janus-drizzle@0.18.0
  - @softistx/janus-redis@0.7.8
  - @softistx/janus-telemetry@0.17.8

## 0.5.3

### Patch Changes

- Updated dependencies [[`61fea02`](https://github.com/softistx/nxgt-janus/commit/61fea02ea3be04ac9c163ff5d11a27b1f95fb629), [`c035796`](https://github.com/softistx/nxgt-janus/commit/c03579601b891a28bf43e740e84148af0f1358bb), [`3bb5eef`](https://github.com/softistx/nxgt-janus/commit/3bb5eef0b518deda31a9c1312b340b4ab5c4763c), [`97b157d`](https://github.com/softistx/nxgt-janus/commit/97b157d6f6971da03bfb65c4b80bc9668f7eec51)]:
  - @softistx/janus@0.45.0
  - @softistx/janus-telemetry@0.17.7
  - @softistx/janus-mongo@0.19.0
  - @softistx/janus-drizzle@0.17.2
  - @softistx/janus-redis@0.7.7

## 0.5.2

### Patch Changes

- Updated dependencies [[`fd7e81e`](https://github.com/softistx/nxgt-janus/commit/fd7e81e365752293e303f72db0501c0d56b3a9a6), [`c4a0c2d`](https://github.com/softistx/nxgt-janus/commit/c4a0c2dd3182a0e703ec8b191eb9f682b3b1f7af)]:
  - @softistx/janus@0.44.0
  - @softistx/janus-drizzle@0.17.1
  - @softistx/janus-mongo@0.18.1
  - @softistx/janus-redis@0.7.6
  - @softistx/janus-telemetry@0.17.6

## 0.5.1

### Patch Changes

- [#497](https://github.com/softistx/nxgt-janus/pull/497) [`86e4cce`](https://github.com/softistx/nxgt-janus/commit/86e4cce2e599d8e2c6a89d69de13bd113140df6c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `connectKit` never requires the opt-in `invitations` table: the kit wires no invitation store, so passing the whole `defineJanusTables()` result as `postgres.tables` no longer fails on a database migrated without it.
- Updated dependencies [[`029d3d4`](https://github.com/softistx/nxgt-janus/commit/029d3d4848a603f43afedc3321c25557dcdecd04), [`226ea08`](https://github.com/softistx/nxgt-janus/commit/226ea08337a823386492a6f7d9f3fab209d6176d), [`a6ab575`](https://github.com/softistx/nxgt-janus/commit/a6ab5752b373b1f2b300b0142f5161ceaa1fadd6), [`c6f000d`](https://github.com/softistx/nxgt-janus/commit/c6f000d5e8de862574a31836cb64136060b17817), [`7c77146`](https://github.com/softistx/nxgt-janus/commit/7c7714687226257d9d455a34254c4fd6c994986f)]:
  - @softistx/janus@0.43.0
  - @softistx/janus-telemetry@0.17.5
  - @softistx/janus-drizzle@0.17.0
  - @softistx/janus-mongo@0.18.0
  - @softistx/janus-redis@0.7.5

## 0.5.0

### Minor Changes

- [#433](https://github.com/softistx/nxgt-janus/pull/433) [`56a9ec7`](https://github.com/softistx/nxgt-janus/commit/56a9ec7ccf493a0ca95759463d4a826a94f0f69f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add the passkey store to the MongoDB and PostgreSQL adapters. `janus-mongo` gains a `passkeys` collection (unique `credentialId`, `userId` index) wired into `createMongoStores`, and `passkeyRegistration` joins the token kinds; run `syncMongoAdapter(db)` before deploying. `janus-drizzle` gains an opt-in `passkeys` table (`defineJanusTables().passkeys`, wired when `options.tables.passkeys` is passed) and `passkeyRegistration` joins the `tokens_kind` check: the migration is in `docs/guide/migrations.md`. `janus-kit` wires the slot over both.

### Patch Changes

- Updated dependencies [[`519f5a7`](https://github.com/softistx/nxgt-janus/commit/519f5a74d99604830a7b7b5a8c5f596f50ee3946), [`519f5a7`](https://github.com/softistx/nxgt-janus/commit/519f5a74d99604830a7b7b5a8c5f596f50ee3946), [`79654ce`](https://github.com/softistx/nxgt-janus/commit/79654ce888d6ce6974d078055c69b476550d1753), [`56a9ec7`](https://github.com/softistx/nxgt-janus/commit/56a9ec7ccf493a0ca95759463d4a826a94f0f69f), [`a1d3caf`](https://github.com/softistx/nxgt-janus/commit/a1d3caf90f182772792e0a0450739beaf68db5d0), [`f61b81a`](https://github.com/softistx/nxgt-janus/commit/f61b81aa10d32c0a5667b75757249338a2a68183)]:
  - @softistx/janus-telemetry@0.17.4
  - @softistx/janus@0.42.0
  - @softistx/janus-mongo@0.17.0
  - @softistx/janus-drizzle@0.16.0
  - @softistx/janus-redis@0.7.4

## 0.4.3

### Patch Changes

- Updated dependencies [[`2c7cd4b`](https://github.com/softistx/nxgt-janus/commit/2c7cd4bda7b6450788edfe63b40adc22992eeaf9)]:
  - @softistx/janus@0.41.0
  - @softistx/janus-drizzle@0.15.3
  - @softistx/janus-mongo@0.16.3
  - @softistx/janus-redis@0.7.3
  - @softistx/janus-telemetry@0.17.3

## 0.4.2

### Patch Changes

- Updated dependencies [[`4ad42ff`](https://github.com/softistx/nxgt-janus/commit/4ad42ffdc21b84b0a27254eef8d3e07ce0ef3233)]:
  - @softistx/janus@0.40.0
  - @softistx/janus-drizzle@0.15.2
  - @softistx/janus-mongo@0.16.2
  - @softistx/janus-redis@0.7.2
  - @softistx/janus-telemetry@0.17.2

## 0.4.1

### Patch Changes

- [#394](https://github.com/softistx/nxgt-janus/pull/394) [`f28f648`](https://github.com/softistx/nxgt-janus/commit/f28f64853b63e936e1c33e9b515fd9bcad793dab) Thanks [@SteveGT96](https://github.com/SteveGT96)! - GitHub Packages drops `peerDependenciesMeta`, so Bun installs the optional peers as required; document the `bun install --omit=peer` workaround. Fixes [#389](https://github.com/softistx/nxgt-janus/issues/389).
- Updated dependencies [[`a123440`](https://github.com/softistx/nxgt-janus/commit/a123440b05f742b3ac56dbc20c07a8f62cef8a1f)]:
  - @softistx/janus@0.39.0
  - @softistx/janus-telemetry@0.17.1
  - @softistx/janus-drizzle@0.15.1
  - @softistx/janus-mongo@0.16.1
  - @softistx/janus-redis@0.7.1

## 0.4.0

### Minor Changes

- [#384](https://github.com/softistx/nxgt-janus/pull/384) [`90b007e`](https://github.com/softistx/nxgt-janus/commit/90b007eb34d3703ec0caf1312857bb72cabd5e2f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - BREAKING: depends on `@softistx/mongo`, `@softistx/redis`, `@softistx/drizzle` and `@softistx/telemetry` from GitHub Packages in place of the `@nxgt/*` packages of the same names. Install the `@softistx/*` package(s) and drop the `@nxgt/*` one(s), then change your imports; the peer floor is raised to the `@softistx` release listed in `peerDependencies`.

### Patch Changes

- Updated dependencies [[`bc217b5`](https://github.com/softistx/nxgt-janus/commit/bc217b58b10f10df63a2a757ae2ceddbb2f4d1fd), [`90b007e`](https://github.com/softistx/nxgt-janus/commit/90b007eb34d3703ec0caf1312857bb72cabd5e2f), [`90b007e`](https://github.com/softistx/nxgt-janus/commit/90b007eb34d3703ec0caf1312857bb72cabd5e2f), [`90b007e`](https://github.com/softistx/nxgt-janus/commit/90b007eb34d3703ec0caf1312857bb72cabd5e2f), [`90b007e`](https://github.com/softistx/nxgt-janus/commit/90b007eb34d3703ec0caf1312857bb72cabd5e2f)]:
  - @softistx/janus@0.38.1
  - @softistx/janus-drizzle@0.15.0
  - @softistx/janus-mongo@0.16.0
  - @softistx/janus-redis@0.7.0
  - @softistx/janus-telemetry@0.17.0

## 0.3.0

### Minor Changes

- [#377](https://github.com/softistx/nxgt-janus/pull/377) [`20631af`](https://github.com/softistx/nxgt-janus/commit/20631af14ed74fad61584ee0fc8d0012419426ee) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Wire the social-login linked-accounts store. The Mongo kit now refuses to start until `syncMongoAdapter(db)` has created the `socialLinks` collection. The PostgreSQL kit wires `social_links` only when `postgres.tables` defines it, and `tables` is now typed as `DrizzleAdapterOptions['tables']`.

### Patch Changes

- Updated dependencies [[`e6431dc`](https://github.com/softistx/nxgt-janus/commit/e6431dc3ac7a161db229badedefb984047fb3944), [`e6431dc`](https://github.com/softistx/nxgt-janus/commit/e6431dc3ac7a161db229badedefb984047fb3944), [`2e1feb9`](https://github.com/softistx/nxgt-janus/commit/2e1feb9e8d21332824d160a56c9f097b25f5e803), [`30d0805`](https://github.com/softistx/nxgt-janus/commit/30d080504ba4248849ec5c1e0096625db7a04459), [`8c059c3`](https://github.com/softistx/nxgt-janus/commit/8c059c314da23455a8fbed9d2c6cd05ad61be22d)]:
  - @softistx/janus@0.38.0
  - @softistx/janus-telemetry@0.16.0
  - @softistx/janus-drizzle@0.14.0
  - @softistx/janus-mongo@0.15.0
  - @softistx/janus-redis@0.6.1

## 0.2.0

### Minor Changes

- [#367](https://github.com/softistx/nxgt-janus/pull/367) [`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Renamed from its @nxgt/ name; published to GitHub Packages (private).

### Patch Changes

- Updated dependencies [[`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c)]:
  - @softistx/janus@0.37.0
  - @softistx/janus-drizzle@0.13.0
  - @softistx/janus-mongo@0.14.0
  - @softistx/janus-redis@0.6.0
  - @softistx/janus-telemetry@0.15.0

## 0.1.36

### Patch Changes

- Updated dependencies [[`571f3d4`](https://github.com/softistx/nxgt-janus/commit/571f3d444b91257e5537688fcb0320272dc1baa5), [`f66234a`](https://github.com/softistx/nxgt-janus/commit/f66234a6d91a61d5fc08150d9b2fa24bc210885a), [`435a5ba`](https://github.com/softistx/nxgt-janus/commit/435a5ba6e076ccd9889f8480b67d40a192860b30), [`dc9854b`](https://github.com/softistx/nxgt-janus/commit/dc9854b70d3eb8277ccae5f7888261e521619bb5), [`1eea0ed`](https://github.com/softistx/nxgt-janus/commit/1eea0edf2f8234de7953db37c3f83a97ce101671), [`dc9854b`](https://github.com/softistx/nxgt-janus/commit/dc9854b70d3eb8277ccae5f7888261e521619bb5)]:
  - @nxgt/janus-mongo@0.13.0
  - @nxgt/janus@0.36.0
  - @nxgt/janus-telemetry@0.14.7
  - @nxgt/janus-drizzle@0.12.1
  - @nxgt/janus-redis@0.5.1

## 0.1.35

### Patch Changes

- Updated dependencies [[`c4f25d3`](https://github.com/softistx/nxgt-janus/commit/c4f25d32bbf0687d948682d5d30dcbb4f22a1221)]:
  - @nxgt/janus@0.35.0
  - @nxgt/janus-mongo@0.12.0
  - @nxgt/janus-drizzle@0.12.0
  - @nxgt/janus-redis@0.5.0
  - @nxgt/janus-telemetry@0.14.6

## 0.1.34

### Patch Changes

- Updated dependencies [[`9981a1a`](https://github.com/softistx/nxgt-janus/commit/9981a1a52af54eb5ac9e09d88367bccba7a7e118), [`9981a1a`](https://github.com/softistx/nxgt-janus/commit/9981a1a52af54eb5ac9e09d88367bccba7a7e118)]:
  - @nxgt/janus-telemetry@0.14.5
  - @nxgt/janus@0.34.0
  - @nxgt/janus-drizzle@0.11.4
  - @nxgt/janus-mongo@0.11.4
  - @nxgt/janus-redis@0.4.23

## 0.1.33

### Patch Changes

- Updated dependencies [[`082162c`](https://github.com/softistx/nxgt-janus/commit/082162c2446a5930db18696b5c9e5183a3749846)]:
  - @nxgt/janus@0.33.0
  - @nxgt/janus-drizzle@0.11.3
  - @nxgt/janus-mongo@0.11.3
  - @nxgt/janus-redis@0.4.22
  - @nxgt/janus-telemetry@0.14.4

## 0.1.32

### Patch Changes

- Updated dependencies [[`37f7928`](https://github.com/softistx/nxgt-janus/commit/37f79283a83abdd483e2e8b23e6211d1c3a17d6b)]:
  - @nxgt/janus@0.32.0
  - @nxgt/janus-drizzle@0.11.2
  - @nxgt/janus-mongo@0.11.2
  - @nxgt/janus-redis@0.4.21
  - @nxgt/janus-telemetry@0.14.3

## 0.1.31

### Patch Changes

- Updated dependencies [[`4399268`](https://github.com/softistx/nxgt-janus/commit/43992681462f21aa54f26016e68dd955cbefe06e)]:
  - @nxgt/janus@0.31.0
  - @nxgt/janus-drizzle@0.11.1
  - @nxgt/janus-mongo@0.11.1
  - @nxgt/janus-redis@0.4.20
  - @nxgt/janus-telemetry@0.14.2

## 0.1.30

### Patch Changes

- Updated dependencies [[`689e0ce`](https://github.com/softistx/nxgt-janus/commit/689e0ce3ab57d3dfc3a9e0f08dd6aad8ebdf44f6)]:
  - @nxgt/janus@0.30.0
  - @nxgt/janus-mongo@0.11.0
  - @nxgt/janus-drizzle@0.11.0
  - @nxgt/janus-redis@0.4.19
  - @nxgt/janus-telemetry@0.14.1

## 0.1.29

### Patch Changes

- Updated dependencies [[`a88acf0`](https://github.com/softistx/nxgt-janus/commit/a88acf0f4e364f413a2b3ad0ae1d11494ffb0241), [`a953d84`](https://github.com/softistx/nxgt-janus/commit/a953d845ff61140be80af7fd3eb805876f1e1b38)]:
  - @nxgt/janus@0.29.0
  - @nxgt/janus-telemetry@0.14.0
  - @nxgt/janus-mongo@0.10.0
  - @nxgt/janus-drizzle@0.10.0
  - @nxgt/janus-redis@0.4.18

## 0.1.28

### Patch Changes

- Updated dependencies [[`ba8ac81`](https://github.com/softistx/nxgt-janus/commit/ba8ac81c6f8149b0063541172c994ed5e5990b91)]:
  - @nxgt/janus@0.28.0
  - @nxgt/janus-drizzle@0.9.3
  - @nxgt/janus-mongo@0.9.5
  - @nxgt/janus-redis@0.4.17
  - @nxgt/janus-telemetry@0.13.4

## 0.1.27

### Patch Changes

- Updated dependencies [[`9783db4`](https://github.com/softistx/nxgt-janus/commit/9783db4f9f68585f45821ce7013aa65d4c4ab5dc)]:
  - @nxgt/janus@0.27.0
  - @nxgt/janus-drizzle@0.9.2
  - @nxgt/janus-mongo@0.9.4
  - @nxgt/janus-redis@0.4.16
  - @nxgt/janus-telemetry@0.13.3

## 0.1.26

### Patch Changes

- Updated dependencies [[`1795b95`](https://github.com/softistx/nxgt-janus/commit/1795b952cc3070c72034ca8aedb7457c45888fde)]:
  - @nxgt/janus@0.26.0
  - @nxgt/janus-drizzle@0.9.1
  - @nxgt/janus-mongo@0.9.3
  - @nxgt/janus-redis@0.4.15
  - @nxgt/janus-telemetry@0.13.2

## 0.1.25

### Patch Changes

- [#235](https://github.com/softistx/nxgt-janus/pull/235) [`35014b0`](https://github.com/softistx/nxgt-janus/commit/35014b0d2bd7076a887ae41da52396a5eed241af) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Documentation only: on PostgreSQL, `kit.auth.collectExpired()` now deletes lapsed tokens, the throttles' counts included, beside lapsed sessions, so the hand-written `delete from tokens` the configuration guide advised is no longer needed. Upgrade `@nxgt/janus-drizzle` to 0.9 and `@nxgt/janus` to 0.25 for it.
- Updated dependencies [[`edabeb3`](https://github.com/softistx/nxgt-janus/commit/edabeb310e1e944c0f555979d5f119302f35618b), [`35014b0`](https://github.com/softistx/nxgt-janus/commit/35014b0d2bd7076a887ae41da52396a5eed241af), [`35014b0`](https://github.com/softistx/nxgt-janus/commit/35014b0d2bd7076a887ae41da52396a5eed241af), [`35014b0`](https://github.com/softistx/nxgt-janus/commit/35014b0d2bd7076a887ae41da52396a5eed241af)]:
  - @nxgt/janus@0.25.0
  - @nxgt/janus-drizzle@0.9.0
  - @nxgt/janus-mongo@0.9.2
  - @nxgt/janus-redis@0.4.14
  - @nxgt/janus-telemetry@0.13.1

## 0.1.24

### Patch Changes

- Updated dependencies [[`7e3bfc8`](https://github.com/softistx/nxgt-janus/commit/7e3bfc837dc8586a41f7630dc98fd48ee199622f), [`04f378c`](https://github.com/softistx/nxgt-janus/commit/04f378c37a55d6b6c9609aab4394e749c6950be2), [`311c80d`](https://github.com/softistx/nxgt-janus/commit/311c80db5875e9e878dfff946b71deac6bf58b16), [`fbe8303`](https://github.com/softistx/nxgt-janus/commit/fbe8303c20d780406e84643e96e9c0845de1ab67)]:
  - @nxgt/janus@0.24.0
  - @nxgt/janus-telemetry@0.13.0
  - @nxgt/janus-drizzle@0.8.1
  - @nxgt/janus-mongo@0.9.1
  - @nxgt/janus-redis@0.4.13

## 0.1.23

### Patch Changes

- Updated dependencies [[`349664c`](https://github.com/softistx/nxgt-janus/commit/349664c16b994a4957ad2e37580b67fd0f2cb22d), [`edbd4f3`](https://github.com/softistx/nxgt-janus/commit/edbd4f3b5a2faed9e2ee8a59ead8910b4b9031ff), [`edbd4f3`](https://github.com/softistx/nxgt-janus/commit/edbd4f3b5a2faed9e2ee8a59ead8910b4b9031ff), [`edbd4f3`](https://github.com/softistx/nxgt-janus/commit/edbd4f3b5a2faed9e2ee8a59ead8910b4b9031ff), [`9e12709`](https://github.com/softistx/nxgt-janus/commit/9e127095d5e1c59e9030200c120ef82bbffe2186)]:
  - @nxgt/janus@0.23.0
  - @nxgt/janus-drizzle@0.8.0
  - @nxgt/janus-mongo@0.9.0
  - @nxgt/janus-telemetry@0.12.0
  - @nxgt/janus-redis@0.4.12

## 0.1.22

### Patch Changes

- [#211](https://github.com/softistx/nxgt-janus/pull/211) [`01867bc`](https://github.com/softistx/nxgt-janus/commit/01867bc438ec82cdcf867ab755a2af72874346bc) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept TypeScript 7 as well as 6: the `typescript` peer is `^6.0.3 || ^7.0.0`. The packages use TypeScript for its type-level API only, and the type tests, including every compile-time refusal, pass under 7.0.2.
- Updated dependencies [[`01867bc`](https://github.com/softistx/nxgt-janus/commit/01867bc438ec82cdcf867ab755a2af72874346bc)]:
  - @nxgt/janus-drizzle@0.7.4
  - @nxgt/janus-mongo@0.8.4
  - @nxgt/janus-redis@0.4.11
  - @nxgt/janus-telemetry@0.11.1
  - @nxgt/janus@0.22.1

## 0.1.21

### Patch Changes

- Updated dependencies [[`8d9256d`](https://github.com/softistx/nxgt-janus/commit/8d9256dc52bf0c4dd5d489cad37c469cdd7ba812)]:
  - @nxgt/janus@0.22.0
  - @nxgt/janus-telemetry@0.11.0
  - @nxgt/janus-drizzle@0.7.3
  - @nxgt/janus-mongo@0.8.3
  - @nxgt/janus-redis@0.4.10

## 0.1.20

### Patch Changes

- Updated dependencies [[`7eed42d`](https://github.com/softistx/nxgt-janus/commit/7eed42dc4c59501810cfbbd49bf7483ebbbad7e6), [`d450195`](https://github.com/softistx/nxgt-janus/commit/d450195141da06ffb138dd74159ee2865bdd7369)]:
  - @nxgt/janus-telemetry@0.10.1
  - @nxgt/janus@0.21.0
  - @nxgt/janus-drizzle@0.7.2
  - @nxgt/janus-mongo@0.8.2
  - @nxgt/janus-redis@0.4.9

## 0.1.19

### Patch Changes

- Updated dependencies [[`e064597`](https://github.com/softistx/nxgt-janus/commit/e0645973a37b64ddd47aa4540fd195172888f9b6), [`9629708`](https://github.com/softistx/nxgt-janus/commit/962970815238b4e6684256c9e891b2e662d76b68)]:
  - @nxgt/janus@0.20.0
  - @nxgt/janus-telemetry@0.10.0
  - @nxgt/janus-drizzle@0.7.1
  - @nxgt/janus-mongo@0.8.1
  - @nxgt/janus-redis@0.4.8

## 0.1.18

### Patch Changes

- Updated dependencies [[`3a4ecaa`](https://github.com/softistx/nxgt-janus/commit/3a4ecaada09a5063c9c803bab383f9c8d2fcb5e3)]:
  - @nxgt/janus@0.19.0
  - @nxgt/janus-drizzle@0.7.0
  - @nxgt/janus-mongo@0.8.0
  - @nxgt/janus-redis@0.4.7
  - @nxgt/janus-telemetry@0.9.1

## 0.1.17

### Patch Changes

- [#198](https://github.com/softistx/nxgt-janus/pull/198) [`62a838f`](https://github.com/softistx/nxgt-janus/commit/62a838fe2bbb25743c556c80e7c3bd4bc8a49232) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the configuration guide says a flushed Redis forgets `@nxgt/janus` 0.18's mail-throttle counts as well as the sign-in counts, and that on PostgreSQL their lapsed rows join the scheduled delete.
- Updated dependencies [[`62a838f`](https://github.com/softistx/nxgt-janus/commit/62a838fe2bbb25743c556c80e7c3bd4bc8a49232), [`62a838f`](https://github.com/softistx/nxgt-janus/commit/62a838fe2bbb25743c556c80e7c3bd4bc8a49232), [`62a838f`](https://github.com/softistx/nxgt-janus/commit/62a838fe2bbb25743c556c80e7c3bd4bc8a49232), [`9fd9e98`](https://github.com/softistx/nxgt-janus/commit/9fd9e987226994c551ae49b27277f52eba605f03)]:
  - @nxgt/janus-drizzle@0.6.3
  - @nxgt/janus@0.18.0
  - @nxgt/janus-telemetry@0.9.0
  - @nxgt/janus-redis@0.4.6
  - @nxgt/janus-mongo@0.7.3

## 0.1.16

### Patch Changes

- Updated dependencies [[`c0a91ca`](https://github.com/softistx/nxgt-janus/commit/c0a91ca63f7baf8285bc6a73f8cad50410531070), [`c0a91ca`](https://github.com/softistx/nxgt-janus/commit/c0a91ca63f7baf8285bc6a73f8cad50410531070)]:
  - @nxgt/janus@0.17.0
  - @nxgt/janus-telemetry@0.8.0
  - @nxgt/janus-drizzle@0.6.2
  - @nxgt/janus-mongo@0.7.2
  - @nxgt/janus-redis@0.4.5

## 0.1.15

### Patch Changes

- Updated dependencies [[`530e301`](https://github.com/softistx/nxgt-janus/commit/530e301eaf523af0b4f1d637e1990564bde70489), [`fba19d4`](https://github.com/softistx/nxgt-janus/commit/fba19d47836fb4dfbe11df7e5a184284082ac061), [`819c954`](https://github.com/softistx/nxgt-janus/commit/819c95494bdefe372284ef25a630c3f601d7765a)]:
  - @nxgt/janus@0.16.0
  - @nxgt/janus-drizzle@0.6.1
  - @nxgt/janus-mongo@0.7.1
  - @nxgt/janus-redis@0.4.4
  - @nxgt/janus-telemetry@0.7.1

## 0.1.14

### Patch Changes

- Updated dependencies [[`3468e6b`](https://github.com/softistx/nxgt-janus/commit/3468e6b1e010e2e50cb0e2e0cf299f469aadf906), [`c69356d`](https://github.com/softistx/nxgt-janus/commit/c69356da514446558f728ac45981aaecef88be1d), [`3468e6b`](https://github.com/softistx/nxgt-janus/commit/3468e6b1e010e2e50cb0e2e0cf299f469aadf906), [`3468e6b`](https://github.com/softistx/nxgt-janus/commit/3468e6b1e010e2e50cb0e2e0cf299f469aadf906), [`203190f`](https://github.com/softistx/nxgt-janus/commit/203190f032dbd2f451f28a244f85ff57f0502713)]:
  - @nxgt/janus-drizzle@0.6.0
  - @nxgt/janus@0.15.0
  - @nxgt/janus-mongo@0.7.0
  - @nxgt/janus-telemetry@0.7.0
  - @nxgt/janus-redis@0.4.3

## 0.1.13

### Patch Changes

- [#169](https://github.com/softistx/nxgt-janus/pull/169) [`d13602d`](https://github.com/softistx/nxgt-janus/commit/d13602dd581540d23cb265452f58c27a992585ff) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the configuration guide's `redis` section says a flushed Redis forgets `@nxgt/janus`'s sign-in counts, and that without Redis, on PostgreSQL, lapsed tokens need a scheduled delete beside `collectExpired()`.
- Updated dependencies [[`f171ae3`](https://github.com/softistx/nxgt-janus/commit/f171ae3abed8780e9cf61999daf48a3d2cd192ef), [`d13602d`](https://github.com/softistx/nxgt-janus/commit/d13602dd581540d23cb265452f58c27a992585ff), [`9931281`](https://github.com/softistx/nxgt-janus/commit/99312817e41913d8b29ed6d1636fad57d3d6da79), [`b3c2487`](https://github.com/softistx/nxgt-janus/commit/b3c248732df07bac2d5ca4e8d218092b491b7b10)]:
  - @nxgt/janus@0.14.0
  - @nxgt/janus-drizzle@0.5.2
  - @nxgt/janus-redis@0.4.2
  - @nxgt/janus-telemetry@0.6.0
  - @nxgt/janus-mongo@0.6.2

## 0.1.12

### Patch Changes

- Updated dependencies [[`fac44ba`](https://github.com/softistx/nxgt-janus/commit/fac44baa935d90c451d05b942c8158606da2f1b2)]:
  - @nxgt/janus@0.13.0
  - @nxgt/janus-drizzle@0.5.1
  - @nxgt/janus-mongo@0.6.1
  - @nxgt/janus-redis@0.4.1
  - @nxgt/janus-telemetry@0.5.1

## 0.1.11

### Patch Changes

- Updated dependencies [[`87852d5`](https://github.com/softistx/nxgt-janus/commit/87852d5652adcc9a980d9a5f700d27defadffcd7), [`1c7d59e`](https://github.com/softistx/nxgt-janus/commit/1c7d59eb7e74ee6e10c662af90fbd097a4132199), [`1c7d59e`](https://github.com/softistx/nxgt-janus/commit/1c7d59eb7e74ee6e10c662af90fbd097a4132199), [`1c7d59e`](https://github.com/softistx/nxgt-janus/commit/1c7d59eb7e74ee6e10c662af90fbd097a4132199), [`1c7d59e`](https://github.com/softistx/nxgt-janus/commit/1c7d59eb7e74ee6e10c662af90fbd097a4132199), [`628385f`](https://github.com/softistx/nxgt-janus/commit/628385f476826095b9fc7fb8483f466c99b22fdc)]:
  - @nxgt/janus@0.12.0
  - @nxgt/janus-drizzle@0.5.0
  - @nxgt/janus-mongo@0.6.0
  - @nxgt/janus-redis@0.4.0
  - @nxgt/janus-telemetry@0.5.0

## 0.1.10

### Patch Changes

- Updated dependencies [[`9e4bbf5`](https://github.com/softistx/nxgt-janus/commit/9e4bbf53891d98be7291f2e7589a5451903bfa73)]:
  - @nxgt/janus@0.11.0
  - @nxgt/janus-drizzle@0.4.1
  - @nxgt/janus-mongo@0.5.1
  - @nxgt/janus-redis@0.3.5
  - @nxgt/janus-telemetry@0.4.1

## 0.1.9

### Patch Changes

- Updated dependencies [[`af8bf10`](https://github.com/softistx/nxgt-janus/commit/af8bf104d671f17a843d672ae86ae9ddad2559fb), [`236d954`](https://github.com/softistx/nxgt-janus/commit/236d95484348f2a37921cf533e3dd8e6c42dda44), [`7a419b9`](https://github.com/softistx/nxgt-janus/commit/7a419b9989de593b354dbf1ffdf6791202be6c0b), [`d759f80`](https://github.com/softistx/nxgt-janus/commit/d759f802a0288ff66b53b62617b3f3233f509e8c), [`0789c39`](https://github.com/softistx/nxgt-janus/commit/0789c39bcc86f0b14738032020254b2d9465da0f), [`a5bc514`](https://github.com/softistx/nxgt-janus/commit/a5bc5147313fa73cbd3f848d2636438bc844896d), [`c9bcfe0`](https://github.com/softistx/nxgt-janus/commit/c9bcfe0ff6eff1347f6116a773be2df9d3893fa6)]:
  - @nxgt/janus@0.10.0
  - @nxgt/janus-drizzle@0.4.0
  - @nxgt/janus-mongo@0.5.0
  - @nxgt/janus-telemetry@0.4.0
  - @nxgt/janus-redis@0.3.4

## 0.1.8

### Patch Changes

- Updated dependencies [[`0be654f`](https://github.com/softistx/nxgt-janus/commit/0be654f2fb2d02186cf68cab070d59b8b039d129)]:
  - @nxgt/janus@0.9.0
  - @nxgt/janus-drizzle@0.3.3
  - @nxgt/janus-mongo@0.4.4
  - @nxgt/janus-redis@0.3.3
  - @nxgt/janus-telemetry@0.3.5

## 0.1.7

### Patch Changes

- [#92](https://github.com/softistx/nxgt-janus/pull/92) [`a72fbc3`](https://github.com/softistx/nxgt-janus/commit/a72fbc30ae56ea0b178b22a62572bb9fbc2bdcb9) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The README states each peer range exactly as the manifest declares it: `@nxgt/mongo` `>=0.17.0 <1` in `@nxgt/janus-mongo`, and in `@nxgt/janus-kit` the `@nxgt/telemetry` `>=0.2.1 <1` that `telemetry: true` needs through `@nxgt/janus-telemetry`.
- Updated dependencies [[`a72fbc3`](https://github.com/softistx/nxgt-janus/commit/a72fbc30ae56ea0b178b22a62572bb9fbc2bdcb9), [`a0efa15`](https://github.com/softistx/nxgt-janus/commit/a0efa15954c723fe11678db2cb1e6f1f8cf470b0)]:
  - @nxgt/janus-mongo@0.4.3
  - @nxgt/janus-telemetry@0.3.4

## 0.1.6

### Patch Changes

- Updated dependencies [[`206c2f0`](https://github.com/softistx/nxgt-janus/commit/206c2f0a2c496b964199a9f3cce5fb9d379cb1a2)]:
  - @nxgt/janus@0.8.0
  - @nxgt/janus-drizzle@0.3.1
  - @nxgt/janus-mongo@0.4.1
  - @nxgt/janus-redis@0.3.1
  - @nxgt/janus-telemetry@0.3.2

## 0.1.5

### Patch Changes

- Updated dependencies [[`9061454`](https://github.com/softistx/nxgt-janus/commit/9061454e31b6a96097bf44467f99e67c32c86c0f)]:
  - @nxgt/janus@0.7.0
  - @nxgt/janus-drizzle@0.3.0
  - @nxgt/janus-mongo@0.4.0
  - @nxgt/janus-redis@0.3.0
  - @nxgt/janus-telemetry@0.3.1

## 0.1.4

### Patch Changes

- Updated dependencies [[`6e06d6f`](https://github.com/softistx/nxgt-janus/commit/6e06d6f918044454f1ea8144b1909c1be57e7579)]:
  - @nxgt/janus@0.6.0
  - @nxgt/janus-telemetry@0.3.0
  - @nxgt/janus-drizzle@0.2.2
  - @nxgt/janus-mongo@0.3.2
  - @nxgt/janus-redis@0.2.2

## 0.1.3

### Patch Changes

- Updated dependencies [[`6ecc391`](https://github.com/softistx/nxgt-janus/commit/6ecc391abfddef55fd4426fd96ecabeb3295308d), [`daa00a1`](https://github.com/softistx/nxgt-janus/commit/daa00a196bd1935d8d53cdb6481367e41e65ee4d)]:
  - @nxgt/janus-drizzle@0.2.1
  - @nxgt/janus-mongo@0.3.1
  - @nxgt/janus@0.5.0
  - @nxgt/janus-telemetry@0.2.0
  - @nxgt/janus-redis@0.2.1

## 0.1.2

### Patch Changes

- Updated dependencies [[`23c5801`](https://github.com/softistx/nxgt-janus/commit/23c5801d801bb927b137da7f88d6abfee853900d)]:
  - @nxgt/janus@0.4.0
  - @nxgt/janus-drizzle@0.2.0
  - @nxgt/janus-mongo@0.3.0
  - @nxgt/janus-redis@0.2.0
  - @nxgt/janus-telemetry@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies [[`93c1530`](https://github.com/softistx/nxgt-janus/commit/93c1530a5a1ae406dbc345e1c20a81da4f074272), [`9c64782`](https://github.com/softistx/nxgt-janus/commit/9c64782611e21e6e62d5cd332b48f982f2cbbc63)]:
  - @nxgt/janus-telemetry@0.1.1
  - @nxgt/janus@0.3.0
  - @nxgt/janus-drizzle@0.1.1
  - @nxgt/janus-mongo@0.2.1
  - @nxgt/janus-redis@0.1.1

## 0.1.0

### Minor Changes

- [#55](https://github.com/softistx/nxgt-janus/pull/55) [`f64375d`](https://github.com/softistx/nxgt-janus/commit/f64375d80d38123d1db931273b5b831a9d4b2fdd) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The first release: `@nxgt/janus` wired for production in one call — PostgreSQL through `@nxgt/janus-drizzle` at `@nxgt/janus-kit/drizzle`, or MongoDB through `@nxgt/janus-mongo` at `@nxgt/janus-kit/mongo`, with sessions and one-time tokens in Redis through `@nxgt/janus-redis`, telemetry through `@nxgt/janus-telemetry`, a health check and a close.

### Patch Changes

- Updated dependencies [[`8534e83`](https://github.com/softistx/nxgt-janus/commit/8534e83e969963fd4a4defc36e0b73a82c88959a), [`6ae6f84`](https://github.com/softistx/nxgt-janus/commit/6ae6f847317f91d836f50666fe6edc5c9d9b6a17), [`b04520d`](https://github.com/softistx/nxgt-janus/commit/b04520df723cedb49863058d10124ee0968dd904), [`ebe6b61`](https://github.com/softistx/nxgt-janus/commit/ebe6b6102bde1d78e52991ba9a41f019ac92452e)]:
  - @nxgt/janus-drizzle@0.1.0
  - @nxgt/janus-redis@0.1.0
  - @nxgt/janus@0.2.2
  - @nxgt/janus-telemetry@0.1.0
