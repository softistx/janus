# @softistx/janus-social

## 0.19.1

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
  - @softistx/janus-mongo@0.40.1

## 0.19.0

### Minor Changes

- [#1242](https://github.com/softistx/janus/pull/1242) [`ed86f1c`](https://github.com/softistx/janus/commit/ed86f1c232e8046bacba8f4686237ade2ad6e565) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `google` and `github` take `clientSecretFile`, the path of a file holding the
  client secret, in place of `clientSecret`, with the checks `clavixProvider`
  makes (regular file, mode `0400` or `0600`, owned by the process's user, not
  empty). Giving both is a `TypeError`. `readSecretFile` and the `SecretSource`
  type are exported.

## 0.18.3

### Patch Changes

- Updated dependencies [[`7826cf6`](https://github.com/softistx/janus/commit/7826cf6131936746538ae9ee5356f84627a420b6)]:
  - @softistx/janus@0.102.0
  - @softistx/janus-mongo@0.40.0

## 0.18.2

### Patch Changes

- Updated dependencies [[`6337a68`](https://github.com/softistx/janus/commit/6337a68c1ef81392be40f30f8d73f2c866ebe275)]:
  - @softistx/janus@0.101.0
  - @softistx/janus-mongo@0.39.2

## 0.18.1

### Patch Changes

- Updated dependencies [[`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4), [`c21041b`](https://github.com/softistx/janus/commit/c21041b5fd4f89cefd81d4e20ead7445d014658f), [`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4)]:
  - @softistx/janus@0.100.0
  - @softistx/janus-mongo@0.39.1

## 0.18.0

### Minor Changes

- [#1214](https://github.com/softistx/janus/pull/1214) [`cd3e22d`](https://github.com/softistx/janus/commit/cd3e22d014711cfd7c27f4c52bce1f74dbd71dce) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The `@softistx/mongo` peer floor rises from 0.27.0 to 0.30.1 (peer
  `>=0.30.1 <1`): 0.30.1 is the oldest version registry.npmjs.org holds, so no
  older one could be installed or tested. Upgrade `@softistx/mongo` to 0.30.1 or
  later. No code changes.

### Patch Changes

- Updated dependencies [[`cd3e22d`](https://github.com/softistx/janus/commit/cd3e22d014711cfd7c27f4c52bce1f74dbd71dce)]:
  - @softistx/janus-mongo@0.39.0

## 0.17.0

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

## 0.16.9

### Patch Changes

- Updated dependencies [[`d1098c5`](https://github.com/softistx/janus/commit/d1098c5b860144048da22348c8c6418471589cbe)]:
  - @softistx/janus@0.99.0
  - @softistx/janus-mongo@0.37.1

## 0.16.8

### Patch Changes

- Updated dependencies [[`7ec09fd`](https://github.com/softistx/janus/commit/7ec09fdf2c5185b3bead8cd39e62e6cccb92ab0b)]:
  - @softistx/janus@0.98.0
  - @softistx/janus-mongo@0.37.0

## 0.16.7

### Patch Changes

- Updated dependencies [[`74f98cf`](https://github.com/softistx/janus/commit/74f98cf79fdb520f63a059da512f4925d441dcbb)]:
  - @softistx/janus@0.97.0
  - @softistx/janus-mongo@0.36.5

## 0.16.6

### Patch Changes

- Updated dependencies [[`90870e6`](https://github.com/softistx/janus/commit/90870e6d47f9334ce27c5b7c407602d53cb65c07)]:
  - @softistx/janus@0.96.0
  - @softistx/janus-mongo@0.36.4

## 0.16.5

### Patch Changes

- Updated dependencies [[`29e44f7`](https://github.com/softistx/janus/commit/29e44f71f553cc20abad0dbe3f220f59b444972c)]:
  - @softistx/janus@0.95.0
  - @softistx/janus-mongo@0.36.3

## 0.16.4

### Patch Changes

- Updated dependencies [[`5fca848`](https://github.com/softistx/janus/commit/5fca848ff32dddf86d5114b60994505676399d0d)]:
  - @softistx/janus@0.94.0
  - @softistx/janus-mongo@0.36.2

## 0.16.3

### Patch Changes

- Updated dependencies [[`73fd292`](https://github.com/softistx/janus/commit/73fd29213c5ec8366a2be61be78f94ebf54ba590)]:
  - @softistx/janus@0.93.0
  - @softistx/janus-mongo@0.36.1

## 0.16.2

### Patch Changes

- Updated dependencies [[`398b5a1`](https://github.com/softistx/janus/commit/398b5a1c5091f34be5b6beca8910e500260a9ee6)]:
  - @softistx/janus@0.92.0
  - @softistx/janus-mongo@0.36.0

## 0.16.1

### Patch Changes

- Updated dependencies [[`5b47c71`](https://github.com/softistx/janus/commit/5b47c7108c65775256178c22e9d3b08033bb2968)]:
  - @softistx/janus@0.91.0
  - @softistx/janus-mongo@0.35.9

## 0.16.0

### Minor Changes

- [#1155](https://github.com/softistx/janus/pull/1155) [`b834a9f`](https://github.com/softistx/janus/commit/b834a9f76d7e7dc406b0c363ad18aa9ce0ae481a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `SocialIdentity` gains optional `givenName`, `familyName` and `locale`, so a social sign-up can start an account with a first name, a last name and a language. They are trimmed and left out when the provider sends none or a blank value. The OpenID Connect engine reads `given_name`, `family_name` and `locale` from the ID token (and from userinfo, for a connection with `userinfo: true`, where the ID token lacks them); the `google`, `microsoft`, `oidc` presets and connections fill them, `github` leaves them out. `SocialProfile`, which `social.signUp` receives, carries them. Additive: nothing changes for an application that ignores them.

### Patch Changes

- Updated dependencies [[`b834a9f`](https://github.com/softistx/janus/commit/b834a9f76d7e7dc406b0c363ad18aa9ce0ae481a)]:
  - @softistx/janus@0.90.0
  - @softistx/janus-mongo@0.35.8

## 0.15.0

### Minor Changes

- [#1150](https://github.com/softistx/janus/pull/1150) [`d7a27fd`](https://github.com/softistx/janus/commit/d7a27fd74d5099f30cefec66fc1ffb605a652afa) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `clavix-export` counts the exported users who hold an active second factor (a confirmed TOTP) and prints "N with a second factor (they enrol again in Clavix; require it on the tenant first)". The new `--mfa-report <file>` option writes their `externalId`s, one a line (mode 0600, never over a file, no secret). Clavix's `users:import` cannot carry a factor over, so those users sign in with a password alone until they enrol again, unless the tenant requires a second factor.

## 0.14.0

### Minor Changes

- [#1147](https://github.com/softistx/janus/pull/1147) [`4d466c7`](https://github.com/softistx/janus/commit/4d466c77bb43a2419d2fcc15d8cfb1a16ba223bb) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `clavix-export` now exports the argon2 (id and i, `v=19`, `m` up to 65536, `t` 1-4, `p` 1-4) and bcrypt (`$2a$`, `$2b$`, `$2y$`, cost 4-11) hashes Clavix accepts, beside scrypt, taken as they are. A hash outside those bounds is still exported without a password and counted; the summary now says "hash(es) not importable, exported without a password". New exports: `isArgon2Hash`, `isBcryptHash`, `isImportableHash`.

## 0.13.0

### Minor Changes

- [#1141](https://github.com/softistx/janus/pull/1141) [`9230d44`](https://github.com/softistx/janus/commit/9230d44d262be89c30deae417364501bdb3cf9bc) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add the `clavix-export` command: it reads a janus Mongo user store and streams the JSON Lines that Clavix's `users:import` reads (id kept when it is a UUID v7, otherwise externalId only; e-mail, verified flag, name, scrypt hash), to a file created with mode 0600, with counts by reason at the end and no hash ever printed. `@softistx/janus-mongo`, `@softistx/mongo` and `mongodb` become optional peers, loaded only by the command. Closes [#1140](https://github.com/softistx/janus/issues/1140).

## 0.12.4

### Patch Changes

- [#1132](https://github.com/softistx/janus/pull/1132) [`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Publish on npmjs with public access: no token or scope mapping is needed to install. The published tarballs no longer carry the declaration files of the conformance fixtures.
- Updated dependencies [[`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549)]:
  - @softistx/janus@0.89.3

## 0.12.3

### Patch Changes

- Updated dependencies [[`55e35a3`](https://github.com/softistx/janus/commit/55e35a3acdac04142a0892775adf6fadbe90894e)]:
  - @softistx/janus@0.89.0

## 0.12.2

### Patch Changes

- Updated dependencies [[`3c3a6a8`](https://github.com/softistx/janus/commit/3c3a6a8760f7f46293a28bd19dce4f41201c0b28)]:
  - @softistx/janus@0.88.0

## 0.12.1

### Patch Changes

- Updated dependencies [[`a729972`](https://github.com/softistx/janus/commit/a729972295c2a399ddade144c9ef16da89fbf82b)]:
  - @softistx/janus@0.87.0

## 0.12.0

### Minor Changes

- [#1092](https://github.com/softistx/janus/pull/1092) [`314f05c`](https://github.com/softistx/janus/commit/314f05cdddd0365c8469d488bbd0f6767d60a5e8) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `clavixProvider()`, "Sign in with Clavix" as a preset over `oidcStepUp`'s engine: give the issuer, the client id, the path of the secret file and the callback. Pushed authorization requests and DPoP are always on, the issuer is `https`, and the client secret is read once from a file only its owner can access (mode `0600` or `0400`, never an option value). An unverified e-mail is handed to the core as `emailVerified: false`, and the core's `EMAIL_UNVERIFIED` decides. `trustProviderMfa` (off by default) sends `max_age` (`mfaMaxAge`, 12 hours by default), verifies the ID token's signature (`alg` ES256 or EdDSA only), `azp` and `iat`, and, when its `acr` or `amr` shows a second factor and its `auth_time` is within `mfaMaxAge`, records `mfa` in the session's `amr` and sets `satisfiesSecondFactor`, so the core signs a user with an active second factor in through an existing link without its own challenge (needs `@softistx/janus` with `satisfiesSecondFactor`). Additive. [#1091](https://github.com/softistx/janus/issues/1091)

### Patch Changes

- Updated dependencies [[`314f05c`](https://github.com/softistx/janus/commit/314f05cdddd0365c8469d488bbd0f6767d60a5e8)]:
  - @softistx/janus@0.86.0

## 0.11.5

### Patch Changes

- Updated dependencies [[`850d308`](https://github.com/softistx/janus/commit/850d308eb6c1ca3843321b53b2ee3a2743decd8b)]:
  - @softistx/janus@0.85.0

## 0.11.4

### Patch Changes

- Updated dependencies [[`6865ebb`](https://github.com/softistx/janus/commit/6865ebb0cbbd7145a25cac65b21016507b2a4f6a)]:
  - @softistx/janus@0.84.0

## 0.11.3

### Patch Changes

- Updated dependencies [[`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188)]:
  - @softistx/janus@0.83.0

## 0.11.2

### Patch Changes

- Updated dependencies [[`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a)]:
  - @softistx/janus@0.82.0

## 0.11.1

### Patch Changes

- Updated dependencies [[`85d4a44`](https://github.com/softistx/janus/commit/85d4a4466a67c3368acced541af9113d0d4fbc8e)]:
  - @softistx/janus@0.81.0

## 0.11.0

### Minor Changes

- [#1042](https://github.com/softistx/janus/pull/1042) [`576fe80`](https://github.com/softistx/janus/commit/576fe8001372b09e5e6e7984946fcf0b41bc753b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A connection record takes an optional `hostedDomain`: the verified ID token's `hd` claim (Google Workspace) must equal it, else the sign-in is refused with `PROVIDER_ERROR`, and `hd` is sent as the authorization hint. `google({ hostedDomain })` now uses the same check: the option is normalised (`Acme.com` works; it used to never match) and the `hd` claim is compared as lowercase ASCII. A `google()` `hostedDomain` that is not a bare domain is now a `TypeError` at wiring.

- [#1041](https://github.com/softistx/janus/pull/1041) [`10e8c0f`](https://github.com/softistx/janus/commit/10e8c0fb14eb586c1e79427d0f14f0f066a1cc98) Thanks [@SteveGT96](https://github.com/SteveGT96)! - OIDC connections: add an opt-in `userinfo: true` record field. After the ID token is verified, the issuer's userinfo endpoint is called through the guarded fetch, its `sub` must equal the ID token's, and only the mapped claims the ID token lacks are filled (the ID token wins). A missing endpoint, a DPoP-bound access token or a failing endpoint is `PROVIDER_ERROR`.

## 0.10.3

### Patch Changes

- [#1033](https://github.com/softistx/nxgt-janus/pull/1033) [`fe44769`](https://github.com/softistx/nxgt-janus/commit/fe447692a219a48b2386cb6a8e932513a698326f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Bump `oauth4webapi` to `^3.8.9`.

## 0.10.2

### Patch Changes

- Updated dependencies [[`2b0dbe9`](https://github.com/softistx/nxgt-janus/commit/2b0dbe96c81b1f88e74588a84e65c45b3d9577fb)]:
  - @softistx/janus@0.80.0

## 0.10.1

### Patch Changes

- [#981](https://github.com/softistx/nxgt-janus/pull/981) [`7c1a24f`](https://github.com/softistx/nxgt-janus/commit/7c1a24f5ce68369d5a3f578ab3ac7af2f50b9e5b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - OIDC connections now connect to the address that was checked: the host of each request (discovery, key set, token, pushed authorization) is resolved once, and the request goes only to the addresses that passed the URL policy, with the name kept for TLS and the `Host` header. A DNS-rebinding server (public to the check, private afterwards) no longer reaches a private address. This is the default transport, on `node:https`; a `fetch` you pass, or an HTTPS proxy named by `HTTPS_PROXY`, keeps the platform's `fetch` and is not pinned.
- Updated dependencies [[`4fb5bcf`](https://github.com/softistx/nxgt-janus/commit/4fb5bcfb214d04e3c19abc7c28b5fb67ca29bf5d)]:
  - @softistx/janus@0.79.0

## 0.10.0

### Minor Changes

- [#979](https://github.com/softistx/nxgt-janus/pull/979) [`738b991`](https://github.com/softistx/nxgt-janus/commit/738b991e91ee1e00d81f7e1e7fc3b6f5145195ef) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `oidcConnections` resists an identity provider mix-up (RFC 9207). `redirectUri` may be a function of the record, for a callback URL per connection, and `connections.callback(id, parameters)` binds a callback to the connection its URL names: a response that arrives at one connection's callback is never redeemed at another's provider. With a function, an unbound callback is refused. A record's `requireIssParameter: true` refuses an authorization response without the `iss` parameter, and `connections.advertisesIssParameter({ issuer })` says whether the provider advertises it. A string `redirectUri` behaves as before. The `OidcConnections` type gains `callback` and `advertisesIssParameter`, so a hand-written double of it needs both.

## 0.9.3

### Patch Changes

- Updated dependencies [[`d28753d`](https://github.com/softistx/nxgt-janus/commit/d28753ddf3def371d68e660b06e0f88c52f147c3), [`84c83a9`](https://github.com/softistx/nxgt-janus/commit/84c83a9f1c169584b378ec62ba26331911ca0306)]:
  - @softistx/janus@0.78.0

## 0.9.2

### Patch Changes

- Updated dependencies [[`43fea1d`](https://github.com/softistx/nxgt-janus/commit/43fea1d89aee68d530ec6dcfbca467f43111e8aa)]:
  - @softistx/janus@0.77.0

## 0.9.1

### Patch Changes

- Updated dependencies [[`6c8f694`](https://github.com/softistx/nxgt-janus/commit/6c8f694068c68f763329089fb7b35f5a506da395), [`4729f1c`](https://github.com/softistx/nxgt-janus/commit/4729f1c5e7ad4844c10dfd4564cbfbf3fe1d96e7)]:
  - @softistx/janus@0.76.0

## 0.9.0

### Minor Changes

- [#943](https://github.com/softistx/nxgt-janus/pull/943) [`49dcac4`](https://github.com/softistx/nxgt-janus/commit/49dcac49cdb8bfb3202f7390faf7e763bc927765) Thanks [@SteveGT96](https://github.com/SteveGT96)! - feat(social): map a provider's upstream `acr` / `amr` into the session's `amr`. A social provider takes `federatedAmr: { acr?, amr? }`, a fixed mapping from upstream values to RFC 8176 methods (`mfa`, `otp`, ...), recorded beside `fed`; `SocialIdentity` gains `amr`, and `oidcProvider` / `oidcStepUp` read the ID token's claims and take the option. Nothing is mapped without it. [#937](https://github.com/softistx/nxgt-janus/issues/937)

- [#947](https://github.com/softistx/nxgt-janus/pull/947) [`f99066d`](https://github.com/softistx/nxgt-janus/commit/f99066d5e0ed0ac73dc67ea25f524bc6c2871173) Thanks [@SteveGT96](https://github.com/SteveGT96)! - feat(social): export `domainOfEmail` and `normalizeDomain`, the e-mail domain normaliser `oidcConnections().forEmail` matches with, so an app's own domain rules (an allowlist, an "SSO required" rule) agree with it. [#945](https://github.com/softistx/nxgt-janus/issues/945)

### Patch Changes

- Updated dependencies [[`49dcac4`](https://github.com/softistx/nxgt-janus/commit/49dcac49cdb8bfb3202f7390faf7e763bc927765), [`894273f`](https://github.com/softistx/nxgt-janus/commit/894273ff1f6883a2e75531146eeb1ed147fee420)]:
  - @softistx/janus@0.75.0

## 0.8.0

### Minor Changes

- [#942](https://github.com/softistx/nxgt-janus/pull/942) [`0adcd8e`](https://github.com/softistx/nxgt-janus/commit/0adcd8e9b5c2eed24e8d1ef656b29a4ca3ccbff7) Thanks [@SteveGT96](https://github.com/SteveGT96)! - feat(social): `oidcConnections({ resolveHost })` replaces the DNS lookup of the URL guard, so a consumer can test discovery without mocking `node:dns/promises`; the `ResolveHost` type is exported. [#936](https://github.com/softistx/nxgt-janus/issues/936)

### Patch Changes

- Updated dependencies [[`554b1de`](https://github.com/softistx/nxgt-janus/commit/554b1de85689324f39aeb35929ea080fe82016e7)]:
  - @softistx/janus@0.74.0

## 0.7.0

### Minor Changes

- [#935](https://github.com/softistx/nxgt-janus/pull/935) [`22938c0`](https://github.com/softistx/nxgt-janus/commit/22938c0fdcbe3e90c6f8e8ae5e8efa4d38e970fd) Thanks [@SteveGT96](https://github.com/SteveGT96)! - breaking: the deprecated `clavix` alias and `ClavixOptions` are removed; use `oidcStepUp` and `OidcStepUpOptions`.

### Patch Changes

- Updated dependencies [[`22938c0`](https://github.com/softistx/nxgt-janus/commit/22938c0fdcbe3e90c6f8e8ae5e8efa4d38e970fd)]:
  - @softistx/janus@0.73.1

## 0.6.1

### Patch Changes

- Updated dependencies [[`c08989d`](https://github.com/softistx/nxgt-janus/commit/c08989dc80995a42b037c17f5273c29970370b6a)]:
  - @softistx/janus@0.73.0

## 0.6.0

### Minor Changes

- [#903](https://github.com/softistx/nxgt-janus/pull/903) [`d683161`](https://github.com/softistx/nxgt-janus/commit/d683161d8222c6bf6b5315d539ba97bec64d12d1) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add OIDC connections: upstream OpenID Connect identity providers that your application stores and reads at sign-in, so a tenant's provider can be added, edited or dropped with no restart. `oidcConnections({ source, redirectUri })` answers `{ resolve, forEmail }`: wire `resolve` into `social.resolveProvider` of `@softistx/janus`, and use `forEmail(email)` for home-realm discovery. The record's `revision` is optional, for your own bookkeeping. `checkConnection(record)` validates a record on your admin write path (its errors start with `checkConnection:`; it refuses a `claims` mapping onto a protocol claim name such as `sub` or `nonce`, and domains whose labels are not `a-z`, `0-9` or `-`) and `createMemoryConnections(records)` is a reference `ConnectionSource`; `OidcConnection`, `ConnectionSource`, `ConnectionClient`, `ConnectionAlgorithm`, `EmailTrust`, `ClaimNames`, `OidcConnections`, `OidcConnectionsOptions`, `AllowUrl` and `IssuerCacheSetting` are exported.
  
  The ID token's signature is always verified, with asymmetric algorithms only (`none` and `HS*` are refused). The e-mail counts per the record's `emailTrust`: `'claimAndDomain'` by default (a true `email_verified` and an address in the connection's `domains`), `'domain'` for providers such as Entra ID, and `'claim'` as a dangerous opt-in. Every URL a tenant names (discovery, token, key set, pushed authorization) must be `https` with a public address; `allowUrl` can only narrow that. Discovery and signing keys are cached per issuer. A malformed stored record is `PROVIDER_ERROR` with the reason `refused` and one process warning (`JANUS_SOCIAL_CONNECTION_REFUSED`). The e-mail must be in the ID token: there is no userinfo fallback yet. The presets are unchanged. See the OIDC connections guide.

### Patch Changes

- Updated dependencies [[`484100e`](https://github.com/softistx/nxgt-janus/commit/484100eb5b6fd10fc3b7f3278caf9bdf6bf2072b)]:
  - @softistx/janus@0.72.0

## 0.5.2

### Patch Changes

- Updated dependencies [[`ff9d162`](https://github.com/softistx/nxgt-janus/commit/ff9d162c77b0be6c6703a0ea6d3c156f54692782)]:
  - @softistx/janus@0.71.0

## 0.5.1

### Patch Changes

- Updated dependencies [[`fc6a247`](https://github.com/softistx/nxgt-janus/commit/fc6a24794c31ad9037ce8996d1eb6e17d7e52218)]:
  - @softistx/janus@0.70.0

## 0.5.0

### Minor Changes

- [#881](https://github.com/softistx/nxgt-janus/pull/881) [`8a04bd7`](https://github.com/softistx/nxgt-janus/commit/8a04bd7007b0c49b2c59db8facc0b4dbc305774b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Per-request step-up in the OpenID Connect presets. A `social.start({ stepUp: { acrValues, maxAge } })` flow now sends `acr_values` and `max_age` (also in a pushed authorization request) and reports the ID token's `acr` and `auth_time` on the identity, so the core can check them.
  
  - **`oidcProvider`, `oidcStepUp` and `clavix` support it** (`supportsStepUp: true`). **`google` and `microsoft` do not** (`supportsStepUp: false`): neither honours `acr_values`, so a flow asking for a step-up through them is refused at `start`. `github` and `oauth2Provider` say nothing, which the core reads as no.
  - **`oidcStepUp` with fixed values** holds both: the flow's request and the fixed `acrValues` / `maxAge` must hold, so the URL carries the `acr_values` they share and the smaller `max_age`; no value in common is a `TypeError` that surfaces as `PROVIDER_ERROR` (`reason: 'refused'`).
  - **Behaviour change: `oidcStepUp`'s fixed-value refusal is now `SOCIAL_STEP_UP_UNMET`** (403), no longer `PROVIDER_ERROR` with `reason: 'refused'`. Code that catches the old code for this refusal must catch the new one.
  - **Behaviour change: the `auth_time` tolerance of `oidcStepUp` is the core's**: an `auth_time` between `now - maxAge - 60 s` and `now + 60 s`, compared in milliseconds. It used to allow 60 s ahead only and compare whole seconds, so a sign-in up to 60 s older than `maxAge` now passes (and `maxAge: 0` means roughly the last minute).

### Patch Changes

- Updated dependencies [[`66fcbe0`](https://github.com/softistx/nxgt-janus/commit/66fcbe0600adb3dbb3715a0a17ec89fa657f7936), [`9dbdfd5`](https://github.com/softistx/nxgt-janus/commit/9dbdfd588b80ec5c2d6172284cc6551ec617dfb0)]:
  - @softistx/janus@0.69.0

## 0.4.1

### Patch Changes

- Updated dependencies [[`d521348`](https://github.com/softistx/nxgt-janus/commit/d521348143c93d2dea80dc115adfb640baf5278a)]:
  - @softistx/janus@0.68.0

## 0.4.0

### Minor Changes

- [#862](https://github.com/softistx/nxgt-janus/pull/862) [`704f3ac`](https://github.com/softistx/nxgt-janus/commit/704f3ac541c51bdb125f35401fa9c2bee4c5177b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `oidcProvider` and `oidcStepUp` (and the deprecated `clavix`) take `pushedAuthorization` and `dpop`, for OpenID Connect servers that require them. `pushedAuthorization: 'auto'` (the default) pushes the authorization request (RFC 9126) when the server's discovery says `require_pushed_authorization_requests: true`, `'always'` whenever it lists a pushed authorization request endpoint; the visitor's URL then carries only `client_id` and `request_uri`. `dpop: true` (ES256) or `{ algorithm: 'ES256' | 'EdDSA' }` sends a DPoP proof with the token request, signed by a fresh non-extractable key per exchange, with one retry on `use_dpop_nonce`. Failures stay `PROVIDER_ERROR`. Servers that do not require either are unaffected. See [Servers that require PAR or DPoP](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-social/docs/guide/par-dpop.md). [#856](https://github.com/softistx/nxgt-janus/issues/856)

## 0.3.8

### Patch Changes

- Updated dependencies [[`3cd8a84`](https://github.com/softistx/nxgt-janus/commit/3cd8a8462932b8a4015886bcb54c9289b74bc62e)]:
  - @softistx/janus@0.67.0

## 0.3.7

### Patch Changes

- Updated dependencies [[`32d6288`](https://github.com/softistx/nxgt-janus/commit/32d6288c7538d9716d630f66fb84e63ce8dea046)]:
  - @softistx/janus@0.66.0

## 0.3.6

### Patch Changes

- Updated dependencies [[`8df5702`](https://github.com/softistx/nxgt-janus/commit/8df570286ff6b872b447cd623da576f9e423c409)]:
  - @softistx/janus@0.65.0

## 0.3.5

### Patch Changes

- Updated dependencies [[`a7722d0`](https://github.com/softistx/nxgt-janus/commit/a7722d0c785e9f3f8cff4fa6d3549ad3d893f1b8)]:
  - @softistx/janus@0.64.0

## 0.3.4

### Patch Changes

- Updated dependencies [[`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c)]:
  - @softistx/janus@0.63.0

## 0.3.3

### Patch Changes

- Updated dependencies [[`65505b7`](https://github.com/softistx/nxgt-janus/commit/65505b7a1d060365bb970d0114893c2989f71539)]:
  - @softistx/janus@0.62.0

## 0.3.2

### Patch Changes

- [#759](https://github.com/softistx/nxgt-janus/pull/759) [`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Install from npm.softistx.com; published to npm.softistx.com and GitHub Packages.
- Updated dependencies [[`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659)]:
  - @softistx/janus@0.61.1

## 0.3.1

### Patch Changes

- Updated dependencies [[`bf857ba`](https://github.com/softistx/nxgt-janus/commit/bf857ba7e89d42553d095c16f3c46743e3dd597f)]:
  - @softistx/janus@0.61.0

## 0.3.0

### Minor Changes

- [#747](https://github.com/softistx/nxgt-janus/pull/747) [`bb2df68`](https://github.com/softistx/nxgt-janus/commit/bb2df68c20e882eb6afdca23a18ce64d4334bbe1) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The step-up OpenID Connect preset is renamed `oidcStepUp` (options `OidcStepUpOptions`, guide `docs/guide/oidc-step-up.md`). Its old name `clavix` and `ClavixOptions` stay as deprecated aliases of the same function and type; move to `oidcStepUp`. Behaviour is unchanged, except that wiring errors now read `oidcStepUp: ...`.

## 0.2.9

### Patch Changes

- Updated dependencies [[`7b318e2`](https://github.com/softistx/nxgt-janus/commit/7b318e2aa685e147cf2b03fc23b7a5e9ea0077f7), [`6b0e8d1`](https://github.com/softistx/nxgt-janus/commit/6b0e8d1437134794e053b6297f68e344f8c85e62)]:
  - @softistx/janus@0.60.0

## 0.2.8

### Patch Changes

- Updated dependencies [[`6526e13`](https://github.com/softistx/nxgt-janus/commit/6526e135ca4983c0e4eeffba8b3ad61a49bd86f2), [`75c2914`](https://github.com/softistx/nxgt-janus/commit/75c2914b4385713063ccbe46d2281428277205b2), [`0f3f0e5`](https://github.com/softistx/nxgt-janus/commit/0f3f0e5816dc7dfce8d148f0dfaeced5f32b8160)]:
  - @softistx/janus@0.59.0

## 0.2.7

### Patch Changes

- Updated dependencies [[`3cc1970`](https://github.com/softistx/nxgt-janus/commit/3cc1970c3c02644557b4c905e324d644aa0df61c)]:
  - @softistx/janus@0.58.0

## 0.2.6

### Patch Changes

- Updated dependencies [[`8422bd9`](https://github.com/softistx/nxgt-janus/commit/8422bd907dc35632bce7486dff8a204ba9296f05), [`c9fb89d`](https://github.com/softistx/nxgt-janus/commit/c9fb89d84a185790f674acc676558d6d1aa2150a)]:
  - @softistx/janus@0.57.0

## 0.2.5

### Patch Changes

- Updated dependencies [[`75c2628`](https://github.com/softistx/nxgt-janus/commit/75c2628a9a00706f857c2b49ab8f22d9bbd24bcf)]:
  - @softistx/janus@0.56.0

## 0.2.4

### Patch Changes

- Updated dependencies [[`6d88c18`](https://github.com/softistx/nxgt-janus/commit/6d88c18990daf2763cd7bfa48a39c8f7ba25f063)]:
  - @softistx/janus@0.55.0

## 0.2.3

### Patch Changes

- Updated dependencies [[`d0f2604`](https://github.com/softistx/nxgt-janus/commit/d0f2604bb71e947bc0612d65a8ed78217c35b74a), [`ef5450e`](https://github.com/softistx/nxgt-janus/commit/ef5450eb52ffa159540379cdfb152ab3e775f57a)]:
  - @softistx/janus@0.54.0

## 0.2.2

### Patch Changes

- Updated dependencies [[`2e43c66`](https://github.com/softistx/nxgt-janus/commit/2e43c66891cbfe6564183c794ec205168e78281b), [`7332dcf`](https://github.com/softistx/nxgt-janus/commit/7332dcf89946f18a7ba6b8cdbfd6cb18d650b28b)]:
  - @softistx/janus@0.53.0

## 0.2.1

### Patch Changes

- Updated dependencies [[`855ea05`](https://github.com/softistx/nxgt-janus/commit/855ea05e434c2361b21b986c88ab779e6375832d)]:
  - @softistx/janus@0.52.0

## 0.2.0

### Minor Changes

- [#644](https://github.com/softistx/nxgt-janus/pull/644) [`0a06b11`](https://github.com/softistx/nxgt-janus/commit/0a06b1138f4b11ab998fa79eebb28f9f2d30fae3) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `clavix(options)`, a preset for a Clavix tenant: it takes the tenant's `issuer` (https) beside the usual credentials, reads the account from the ID token like `oidcProvider`, and takes an optional fixed step-up. `acrValues` and `maxAge` are sent as `acr_values` and `max_age`, and the sign-in is refused (`PROVIDER_ERROR`, reason `refused`) unless the ID token's `acr` is one of `acrValues` and its `auth_time` is no older than `maxAge` seconds.

## 0.1.13

### Patch Changes

- Updated dependencies [[`43e80ce`](https://github.com/softistx/nxgt-janus/commit/43e80cedb75be2b57ff2b0e22393bf762eeb09eb)]:
  - @softistx/janus@0.51.0

## 0.1.12

### Patch Changes

- Updated dependencies [[`4d06e5e`](https://github.com/softistx/nxgt-janus/commit/4d06e5e12ec15bc59d7e99b4020593f88dd27ffc)]:
  - @softistx/janus@0.50.0

## 0.1.11

### Patch Changes

- Updated dependencies [[`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268)]:
  - @softistx/janus@0.49.0

## 0.1.10

### Patch Changes

- Updated dependencies [[`55f2f3f`](https://github.com/softistx/nxgt-janus/commit/55f2f3f2a589cf11b25d6af7275e8cee231ea481), [`9570691`](https://github.com/softistx/nxgt-janus/commit/9570691233cf68b3fb986ae52692b7473f5a4ad7)]:
  - @softistx/janus@0.48.0

## 0.1.9

### Patch Changes

- Updated dependencies [[`37df454`](https://github.com/softistx/nxgt-janus/commit/37df454839b3ffb2c35a26e32189720ade4be775), [`2bf2fcb`](https://github.com/softistx/nxgt-janus/commit/2bf2fcbd557caab29ccc716b0efc295e7901a915), [`8e176af`](https://github.com/softistx/nxgt-janus/commit/8e176af2be6e5899efeaff59ba049c81187af9d8), [`6b2b94c`](https://github.com/softistx/nxgt-janus/commit/6b2b94cc4192b875aac437233d5bba05c2eb066e)]:
  - @softistx/janus@0.47.0

## 0.1.8

### Patch Changes

- Updated dependencies [[`fd9bd79`](https://github.com/softistx/nxgt-janus/commit/fd9bd79b0ae1e640d5141bc57e46d57faaea995d)]:
  - @softistx/janus@0.46.0

## 0.1.7

### Patch Changes

- Updated dependencies [[`61fea02`](https://github.com/softistx/nxgt-janus/commit/61fea02ea3be04ac9c163ff5d11a27b1f95fb629), [`97b157d`](https://github.com/softistx/nxgt-janus/commit/97b157d6f6971da03bfb65c4b80bc9668f7eec51)]:
  - @softistx/janus@0.45.0

## 0.1.6

### Patch Changes

- Updated dependencies [[`fd7e81e`](https://github.com/softistx/nxgt-janus/commit/fd7e81e365752293e303f72db0501c0d56b3a9a6), [`c4a0c2d`](https://github.com/softistx/nxgt-janus/commit/c4a0c2dd3182a0e703ec8b191eb9f682b3b1f7af)]:
  - @softistx/janus@0.44.0

## 0.1.5

### Patch Changes

- Updated dependencies [[`029d3d4`](https://github.com/softistx/nxgt-janus/commit/029d3d4848a603f43afedc3321c25557dcdecd04), [`226ea08`](https://github.com/softistx/nxgt-janus/commit/226ea08337a823386492a6f7d9f3fab209d6176d), [`a6ab575`](https://github.com/softistx/nxgt-janus/commit/a6ab5752b373b1f2b300b0142f5161ceaa1fadd6)]:
  - @softistx/janus@0.43.0

## 0.1.4

### Patch Changes

- Updated dependencies [[`519f5a7`](https://github.com/softistx/nxgt-janus/commit/519f5a74d99604830a7b7b5a8c5f596f50ee3946), [`79654ce`](https://github.com/softistx/nxgt-janus/commit/79654ce888d6ce6974d078055c69b476550d1753), [`a1d3caf`](https://github.com/softistx/nxgt-janus/commit/a1d3caf90f182772792e0a0450739beaf68db5d0), [`f61b81a`](https://github.com/softistx/nxgt-janus/commit/f61b81aa10d32c0a5667b75757249338a2a68183)]:
  - @softistx/janus@0.42.0

## 0.1.3

### Patch Changes

- Updated dependencies [[`2c7cd4b`](https://github.com/softistx/nxgt-janus/commit/2c7cd4bda7b6450788edfe63b40adc22992eeaf9)]:
  - @softistx/janus@0.41.0

## 0.1.2

### Patch Changes

- Updated dependencies [[`4ad42ff`](https://github.com/softistx/nxgt-janus/commit/4ad42ffdc21b84b0a27254eef8d3e07ce0ef3233)]:
  - @softistx/janus@0.40.0

## 0.1.1

### Patch Changes

- Updated dependencies [[`a123440`](https://github.com/softistx/nxgt-janus/commit/a123440b05f742b3ac56dbc20c07a8f62cef8a1f)]:
  - @softistx/janus@0.39.0

## 0.1.0

### Minor Changes

- [#373](https://github.com/softistx/nxgt-janus/pull/373) [`1bbe2d3`](https://github.com/softistx/nxgt-janus/commit/1bbe2d35f5cd96df0243e8ea0bc66afd4fa8e2e9) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The first release: social sign-in providers for `@softistx/janus` on oauth4webapi. `google()`, `github()` and `microsoft()` presets, `oidcProvider()` for any OpenID Connect provider and `oauth2Provider()` for a plain OAuth 2.0 one, with PKCE `S256`, `state` and `nonce`, and failures as the core's `SocialError` (`PROVIDER_ERROR`, with a `reason` for logs).
  
  Every request to the identity provider has a timeout: the `timeout` option (milliseconds, `10000` by default) on the presets, `oidcProvider()` and `oauth2Provider()` covers discovery, the token request, the JWKS, GitHub's API calls and the `fetch` handed to `identity`. A request past it fails as `PROVIDER_ERROR` with the reason `unreachable`.

### Patch Changes

- Updated dependencies [[`e6431dc`](https://github.com/softistx/nxgt-janus/commit/e6431dc3ac7a161db229badedefb984047fb3944), [`30d0805`](https://github.com/softistx/nxgt-janus/commit/30d080504ba4248849ec5c1e0096625db7a04459)]:
  - @softistx/janus@0.38.0
