# @nxgt/janus-mail

## 0.26.49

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

## 0.26.48

### Patch Changes

- Updated dependencies [[`7826cf6`](https://github.com/softistx/janus/commit/7826cf6131936746538ae9ee5356f84627a420b6)]:
  - @softistx/janus@0.102.0

## 0.26.47

### Patch Changes

- Updated dependencies [[`6337a68`](https://github.com/softistx/janus/commit/6337a68c1ef81392be40f30f8d73f2c866ebe275)]:
  - @softistx/janus@0.101.0

## 0.26.46

### Patch Changes

- Updated dependencies [[`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4), [`c21041b`](https://github.com/softistx/janus/commit/c21041b5fd4f89cefd81d4e20ead7445d014658f), [`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4)]:
  - @softistx/janus@0.100.0

## 0.26.45

### Patch Changes

- Updated dependencies [[`d1098c5`](https://github.com/softistx/janus/commit/d1098c5b860144048da22348c8c6418471589cbe)]:
  - @softistx/janus@0.99.0

## 0.26.44

### Patch Changes

- Updated dependencies [[`7ec09fd`](https://github.com/softistx/janus/commit/7ec09fdf2c5185b3bead8cd39e62e6cccb92ab0b)]:
  - @softistx/janus@0.98.0

## 0.26.43

### Patch Changes

- Updated dependencies [[`74f98cf`](https://github.com/softistx/janus/commit/74f98cf79fdb520f63a059da512f4925d441dcbb)]:
  - @softistx/janus@0.97.0

## 0.26.42

### Patch Changes

- Updated dependencies [[`90870e6`](https://github.com/softistx/janus/commit/90870e6d47f9334ce27c5b7c407602d53cb65c07)]:
  - @softistx/janus@0.96.0

## 0.26.41

### Patch Changes

- Updated dependencies [[`29e44f7`](https://github.com/softistx/janus/commit/29e44f71f553cc20abad0dbe3f220f59b444972c)]:
  - @softistx/janus@0.95.0

## 0.26.40

### Patch Changes

- Updated dependencies [[`5fca848`](https://github.com/softistx/janus/commit/5fca848ff32dddf86d5114b60994505676399d0d)]:
  - @softistx/janus@0.94.0

## 0.26.39

### Patch Changes

- Updated dependencies [[`73fd292`](https://github.com/softistx/janus/commit/73fd29213c5ec8366a2be61be78f94ebf54ba590)]:
  - @softistx/janus@0.93.0

## 0.26.38

### Patch Changes

- Updated dependencies [[`398b5a1`](https://github.com/softistx/janus/commit/398b5a1c5091f34be5b6beca8910e500260a9ee6)]:
  - @softistx/janus@0.92.0

## 0.26.37

### Patch Changes

- Updated dependencies [[`5b47c71`](https://github.com/softistx/janus/commit/5b47c7108c65775256178c22e9d3b08033bb2968)]:
  - @softistx/janus@0.91.0

## 0.26.36

### Patch Changes

- [`e4c1156`](https://github.com/softistx/janus/commit/e4c115633caa51523be338d47e25d3b245dd2937) - Rebuild the shipped `mails/` on `@softistx/mail-ui` 1.5.3, `@softistx/mail-config` 1.2.3 and `@softistx/mail-presets` 1.8.4: the HTML differs by a trailing space after the root `div`, the `.txt` parts are unchanged.

## 0.26.35

### Patch Changes

- Updated dependencies [[`b834a9f`](https://github.com/softistx/janus/commit/b834a9f76d7e7dc406b0c363ad18aa9ce0ae481a)]:
  - @softistx/janus@0.90.0

## 0.26.34

### Patch Changes

- [#1132](https://github.com/softistx/janus/pull/1132) [`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Publish on npmjs with public access: no token or scope mapping is needed to install. The published tarballs no longer carry the declaration files of the conformance fixtures.
- Updated dependencies [[`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549)]:
  - @softistx/janus@0.89.3

## 0.26.33

### Patch Changes

- Updated dependencies [[`55e35a3`](https://github.com/softistx/janus/commit/55e35a3acdac04142a0892775adf6fadbe90894e)]:
  - @softistx/janus@0.89.0

## 0.26.32

### Patch Changes

- Updated dependencies [[`3c3a6a8`](https://github.com/softistx/janus/commit/3c3a6a8760f7f46293a28bd19dce4f41201c0b28)]:
  - @softistx/janus@0.88.0

## 0.26.31

### Patch Changes

- Updated dependencies [[`a729972`](https://github.com/softistx/janus/commit/a729972295c2a399ddade144c9ef16da89fbf82b)]:
  - @softistx/janus@0.87.0

## 0.26.30

### Patch Changes

- Updated dependencies [[`314f05c`](https://github.com/softistx/janus/commit/314f05cdddd0365c8469d488bbd0f6767d60a5e8)]:
  - @softistx/janus@0.86.0

## 0.26.29

### Patch Changes

- Updated dependencies [[`850d308`](https://github.com/softistx/janus/commit/850d308eb6c1ca3843321b53b2ee3a2743decd8b)]:
  - @softistx/janus@0.85.0

## 0.26.28

### Patch Changes

- Updated dependencies [[`6865ebb`](https://github.com/softistx/janus/commit/6865ebb0cbbd7145a25cac65b21016507b2a4f6a)]:
  - @softistx/janus@0.84.0

## 0.26.27

### Patch Changes

- Updated dependencies [[`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188)]:
  - @softistx/janus@0.83.0

## 0.26.26

### Patch Changes

- Updated dependencies [[`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a)]:
  - @softistx/janus@0.82.0

## 0.26.25

### Patch Changes

- Updated dependencies [[`85d4a44`](https://github.com/softistx/janus/commit/85d4a4466a67c3368acced541af9113d0d4fbc8e)]:
  - @softistx/janus@0.81.0

## 0.26.24

### Patch Changes

- Updated dependencies [[`2b0dbe9`](https://github.com/softistx/nxgt-janus/commit/2b0dbe96c81b1f88e74588a84e65c45b3d9577fb)]:
  - @softistx/janus@0.80.0

## 0.26.23

### Patch Changes

- Updated dependencies [[`4fb5bcf`](https://github.com/softistx/nxgt-janus/commit/4fb5bcfb214d04e3c19abc7c28b5fb67ca29bf5d)]:
  - @softistx/janus@0.79.0

## 0.26.22

### Patch Changes

- Updated dependencies [[`d28753d`](https://github.com/softistx/nxgt-janus/commit/d28753ddf3def371d68e660b06e0f88c52f147c3), [`84c83a9`](https://github.com/softistx/nxgt-janus/commit/84c83a9f1c169584b378ec62ba26331911ca0306)]:
  - @softistx/janus@0.78.0

## 0.26.21

### Patch Changes

- Updated dependencies [[`43fea1d`](https://github.com/softistx/nxgt-janus/commit/43fea1d89aee68d530ec6dcfbca467f43111e8aa)]:
  - @softistx/janus@0.77.0

## 0.26.20

### Patch Changes

- Updated dependencies [[`6c8f694`](https://github.com/softistx/nxgt-janus/commit/6c8f694068c68f763329089fb7b35f5a506da395), [`4729f1c`](https://github.com/softistx/nxgt-janus/commit/4729f1c5e7ad4844c10dfd4564cbfbf3fe1d96e7)]:
  - @softistx/janus@0.76.0

## 0.26.19

### Patch Changes

- Updated dependencies [[`49dcac4`](https://github.com/softistx/nxgt-janus/commit/49dcac49cdb8bfb3202f7390faf7e763bc927765), [`894273f`](https://github.com/softistx/nxgt-janus/commit/894273ff1f6883a2e75531146eeb1ed147fee420)]:
  - @softistx/janus@0.75.0

## 0.26.18

### Patch Changes

- Updated dependencies [[`554b1de`](https://github.com/softistx/nxgt-janus/commit/554b1de85689324f39aeb35929ea080fe82016e7)]:
  - @softistx/janus@0.74.0

## 0.26.17

### Patch Changes

- [#935](https://github.com/softistx/nxgt-janus/pull/935) [`d116dec`](https://github.com/softistx/nxgt-janus/commit/d116decfbb9d431e459e008cca9a8cc6add09ae6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - publish to registry.npmjs.org, public; README install section
- Updated dependencies [[`22938c0`](https://github.com/softistx/nxgt-janus/commit/22938c0fdcbe3e90c6f8e8ae5e8efa4d38e970fd)]:
  - @softistx/janus@0.73.1

## 0.26.16

### Patch Changes

- Updated dependencies [[`c08989d`](https://github.com/softistx/nxgt-janus/commit/c08989dc80995a42b037c17f5273c29970370b6a)]:
  - @softistx/janus@0.73.0

## 0.26.15

### Patch Changes

- Updated dependencies [[`484100e`](https://github.com/softistx/nxgt-janus/commit/484100eb5b6fd10fc3b7f3278caf9bdf6bf2072b)]:
  - @softistx/janus@0.72.0

## 0.26.14

### Patch Changes

- Updated dependencies [[`ff9d162`](https://github.com/softistx/nxgt-janus/commit/ff9d162c77b0be6c6703a0ea6d3c156f54692782)]:
  - @softistx/janus@0.71.0

## 0.26.13

### Patch Changes

- Updated dependencies [[`fc6a247`](https://github.com/softistx/nxgt-janus/commit/fc6a24794c31ad9037ce8996d1eb6e17d7e52218)]:
  - @softistx/janus@0.70.0

## 0.26.12

### Patch Changes

- Updated dependencies [[`66fcbe0`](https://github.com/softistx/nxgt-janus/commit/66fcbe0600adb3dbb3715a0a17ec89fa657f7936), [`9dbdfd5`](https://github.com/softistx/nxgt-janus/commit/9dbdfd588b80ec5c2d6172284cc6551ec617dfb0)]:
  - @softistx/janus@0.69.0

## 0.26.11

### Patch Changes

- Updated dependencies [[`d521348`](https://github.com/softistx/nxgt-janus/commit/d521348143c93d2dea80dc115adfb640baf5278a)]:
  - @softistx/janus@0.68.0

## 0.26.10

### Patch Changes

- Updated dependencies [[`3cd8a84`](https://github.com/softistx/nxgt-janus/commit/3cd8a8462932b8a4015886bcb54c9289b74bc62e)]:
  - @softistx/janus@0.67.0

## 0.26.9

### Patch Changes

- Updated dependencies [[`32d6288`](https://github.com/softistx/nxgt-janus/commit/32d6288c7538d9716d630f66fb84e63ce8dea046)]:
  - @softistx/janus@0.66.0

## 0.26.8

### Patch Changes

- Updated dependencies [[`8df5702`](https://github.com/softistx/nxgt-janus/commit/8df570286ff6b872b447cd623da576f9e423c409)]:
  - @softistx/janus@0.65.0

## 0.26.7

### Patch Changes

- [#779](https://github.com/softistx/nxgt-janus/pull/779) [`97acd77`](https://github.com/softistx/nxgt-janus/commit/97acd77293a600aee438bc57cc819b265180ea60) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Declarations are now emitted by TypeScript 7.

## 0.26.6

### Patch Changes

- Updated dependencies [[`a7722d0`](https://github.com/softistx/nxgt-janus/commit/a7722d0c785e9f3f8cff4fa6d3549ad3d893f1b8)]:
  - @softistx/janus@0.64.0

## 0.26.5

### Patch Changes

- [#771](https://github.com/softistx/nxgt-janus/pull/771) [`1f37775`](https://github.com/softistx/nxgt-janus/commit/1f377755d7f5ab7fe5adb3a18568e1bf2f1e0b0e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Build the default e-mails with `@maizzle/framework` 6.3.2 (from 6.1.7).
  
  - **Text parts:** byte for byte the same as in 0.26.4. Under 6.3.2 the build:
    - puts the preheader back as the first paragraph;
    - keeps each summary row (`Device {{ device }}`) on one line;
    - drops the "open this link" sentence only in the e-mails that dropped it before;
    - reads the `<h1>` title through its HTML entities when it checks the tidied text.
  - **HTML parts:** two changes come from Maizzle itself, and neither changes what a reader sees.
    - The button link gains `mso-padding-alt:0;` (Outlook).
    - The hidden preheader filler is written as character references.
  - **Build guard:** the build now fails, naming the e-mail, when it finds a hidden preheader it cannot carry into the text part.
  
  Fixes [#764](https://github.com/softistx/nxgt-janus/issues/764)

## 0.26.4

### Patch Changes

- Updated dependencies [[`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c)]:
  - @softistx/janus@0.63.0

## 0.26.3

### Patch Changes

- Updated dependencies [[`65505b7`](https://github.com/softistx/nxgt-janus/commit/65505b7a1d060365bb970d0114893c2989f71539)]:
  - @softistx/janus@0.62.0

## 0.26.2

### Patch Changes

- [#759](https://github.com/softistx/nxgt-janus/pull/759) [`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Install from npm.softistx.com; published to npm.softistx.com and GitHub Packages.
- Updated dependencies [[`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659)]:
  - @softistx/janus@0.61.1

## 0.26.1

### Patch Changes

- Updated dependencies [[`bf857ba`](https://github.com/softistx/nxgt-janus/commit/bf857ba7e89d42553d095c16f3c46743e3dd597f)]:
  - @softistx/janus@0.61.0

## 0.26.0

### Minor Changes

- [#740](https://github.com/softistx/nxgt-janus/pull/740) [`9f9134b`](https://github.com/softistx/nxgt-janus/commit/9f9134b9830968445684e1cc9a9964edfad5dc3c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `mail.apiKeyExpiring(to, { key, place, link }, options?)`: the warning that an API key lapses soon, in English and French, for a daily sweep over `auth.apiKeys.expiring({ within })`. It names the key (`key.name`, never its hint), the place it is bound to (`place`, the display name only the application knows) and the day it lapses, a long date in the recipient's locale from `key.expiresAt` (in `options.timeZone`, UTC by default, or `options.expiresOn` as text), with a button to `link`, the page where the keys are managed. A key already lapsed by `janusMail({ clock })` is refused with a `TypeError`, as is a time zone `Intl` does not know.
  
  There are now twenty templates: with a locale beyond `en` and `fr`, `templates` must also give `apiKeyExpiring` (`brand`, `name`, `keyName`, `place`, `expiresOn`, `link`).

### Patch Changes

- Updated dependencies [[`7b318e2`](https://github.com/softistx/nxgt-janus/commit/7b318e2aa685e147cf2b03fc23b7a5e9ea0077f7), [`6b0e8d1`](https://github.com/softistx/nxgt-janus/commit/6b0e8d1437134794e053b6297f68e344f8c85e62)]:
  - @softistx/janus@0.60.0

## 0.25.12

### Patch Changes

- Updated dependencies [[`6526e13`](https://github.com/softistx/nxgt-janus/commit/6526e135ca4983c0e4eeffba8b3ad61a49bd86f2), [`75c2914`](https://github.com/softistx/nxgt-janus/commit/75c2914b4385713063ccbe46d2281428277205b2), [`0f3f0e5`](https://github.com/softistx/nxgt-janus/commit/0f3f0e5816dc7dfce8d148f0dfaeced5f32b8160)]:
  - @softistx/janus@0.59.0

## 0.25.11

### Patch Changes

- Updated dependencies [[`3cc1970`](https://github.com/softistx/nxgt-janus/commit/3cc1970c3c02644557b4c905e324d644aa0df61c)]:
  - @softistx/janus@0.58.0

## 0.25.10

### Patch Changes

- Updated dependencies [[`8422bd9`](https://github.com/softistx/nxgt-janus/commit/8422bd907dc35632bce7486dff8a204ba9296f05), [`c9fb89d`](https://github.com/softistx/nxgt-janus/commit/c9fb89d84a185790f674acc676558d6d1aa2150a)]:
  - @softistx/janus@0.57.0

## 0.25.9

### Patch Changes

- Updated dependencies [[`75c2628`](https://github.com/softistx/nxgt-janus/commit/75c2628a9a00706f857c2b49ab8f22d9bbd24bcf)]:
  - @softistx/janus@0.56.0

## 0.25.8

### Patch Changes

- Updated dependencies [[`6d88c18`](https://github.com/softistx/nxgt-janus/commit/6d88c18990daf2763cd7bfa48a39c8f7ba25f063)]:
  - @softistx/janus@0.55.0

## 0.25.7

### Patch Changes

- Updated dependencies [[`d0f2604`](https://github.com/softistx/nxgt-janus/commit/d0f2604bb71e947bc0612d65a8ed78217c35b74a), [`ef5450e`](https://github.com/softistx/nxgt-janus/commit/ef5450eb52ffa159540379cdfb152ab3e775f57a)]:
  - @softistx/janus@0.54.0

## 0.25.6

### Patch Changes

- Updated dependencies [[`2e43c66`](https://github.com/softistx/nxgt-janus/commit/2e43c66891cbfe6564183c794ec205168e78281b), [`7332dcf`](https://github.com/softistx/nxgt-janus/commit/7332dcf89946f18a7ba6b8cdbfd6cb18d650b28b)]:
  - @softistx/janus@0.53.0

## 0.25.5

### Patch Changes

- Updated dependencies [[`855ea05`](https://github.com/softistx/nxgt-janus/commit/855ea05e434c2361b21b986c88ab779e6375832d)]:
  - @softistx/janus@0.52.0

## 0.25.4

### Patch Changes

- Updated dependencies [[`43e80ce`](https://github.com/softistx/nxgt-janus/commit/43e80cedb75be2b57ff2b0e22393bf762eeb09eb)]:
  - @softistx/janus@0.51.0

## 0.25.3

### Patch Changes

- Updated dependencies [[`4d06e5e`](https://github.com/softistx/nxgt-janus/commit/4d06e5e12ec15bc59d7e99b4020593f88dd27ffc)]:
  - @softistx/janus@0.50.0

## 0.25.2

### Patch Changes

- Updated dependencies [[`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268)]:
  - @softistx/janus@0.49.0

## 0.25.1

### Patch Changes

- Updated dependencies [[`55f2f3f`](https://github.com/softistx/nxgt-janus/commit/55f2f3f2a589cf11b25d6af7275e8cee231ea481), [`9570691`](https://github.com/softistx/nxgt-janus/commit/9570691233cf68b3fb986ae52692b7473f5a4ad7)]:
  - @softistx/janus@0.48.0

## 0.25.0

### Minor Changes

- [#591](https://github.com/softistx/nxgt-janus/pull/591) [`6b2b94c`](https://github.com/softistx/nxgt-janus/commit/6b2b94cc4192b875aac437233d5bba05c2eb066e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - An invitation can be issued by the system, with no inviter. `invitations.issue({ …, invitedBy: null })` stores and answers `invitedBy: null` (a first administrator created from a script has no user to be the inviter); `invitedBy` stays required, so leaving it out is still a type error and `INVITATION_INVALID` (`field: 'invitedBy'`), never a silent system issue. `Invitation.invitedBy`, `InvitationRecord.invitedBy` and the `invitedBy` of the invitation events are now `Id | null`: **code that reads them must handle `null`**, and **a custom `InvitationStore` must store and return `null`** (the conformance case `invitations.insert.system` checks it). `@softistx/janus-mongo` accepts `null` in its collection schema: **run `syncMongoInvitations` (or `syncAll`) before deploying**, or an insert with `invitedBy: null` fails the stored validator. `@softistx/janus-drizzle` drops `NOT NULL` from `invitations.invited_by`: **a migration is needed if you use invitations** (`ALTER TABLE "invitations" ALTER COLUMN "invited_by" DROP NOT NULL`, see the migrations guide, "To 0.19"). `@softistx/janus-graphql` makes `JanusInvitation.invitedBy` nullable (`ID`, was `ID!`); the `issueInvitation` mutation still records the signed-in user. `@softistx/janus-mail`: `mail.invitation(to, { inviter?, … })` takes no `inviter` for such an invitation, and the e-mail names no one: « Vous êtes invité à rejoindre {organization} » / "You are invited to join {organization}", in the subject, the HTML and the text; templates of your own are given `inviter` only when there is one. Fixes [#563](https://github.com/softistx/nxgt-janus/issues/563).

### Patch Changes

- Updated dependencies [[`37df454`](https://github.com/softistx/nxgt-janus/commit/37df454839b3ffb2c35a26e32189720ade4be775), [`2bf2fcb`](https://github.com/softistx/nxgt-janus/commit/2bf2fcbd557caab29ccc716b0efc295e7901a915), [`8e176af`](https://github.com/softistx/nxgt-janus/commit/8e176af2be6e5899efeaff59ba049c81187af9d8), [`6b2b94c`](https://github.com/softistx/nxgt-janus/commit/6b2b94cc4192b875aac437233d5bba05c2eb066e)]:
  - @softistx/janus@0.47.0

## 0.24.2

### Patch Changes

- Updated dependencies [[`fd9bd79`](https://github.com/softistx/nxgt-janus/commit/fd9bd79b0ae1e640d5141bc57e46d57faaea995d)]:
  - @softistx/janus@0.46.0

## 0.24.1

### Patch Changes

- Updated dependencies [[`61fea02`](https://github.com/softistx/nxgt-janus/commit/61fea02ea3be04ac9c163ff5d11a27b1f95fb629), [`97b157d`](https://github.com/softistx/nxgt-janus/commit/97b157d6f6971da03bfb65c4b80bc9668f7eec51)]:
  - @softistx/janus@0.45.0

## 0.24.0

### Minor Changes

- [#574](https://github.com/softistx/nxgt-janus/pull/574) [`006179e`](https://github.com/softistx/nxgt-janus/commit/006179ecca437f274427ae9a6e54aad503ef7d11) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The `invitation` e-mail opens with a greeting when `to.name` is given ("Hello Ada," / "Bonjour Ada,"), and stays as it was without one. `to.name` is optional, and templates of your own receive it as the optional `invitee` variable.

## 0.23.0

### Minor Changes

- [#530](https://github.com/softistx/nxgt-janus/pull/530) [`c5f0998`](https://github.com/softistx/nxgt-janus/commit/c5f0998d6e55be798de1fc35e70eaaa07d1a22c2) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `JanusMail` now exposes `fallbackLocale`, the locale sent when the recipient wants none of `locales` (the configured one, else `en`, else the first of `locales`). `securityNotices` uses it, so the time written by `when(at, locale)` for an account whose locale the mail does not support follows the same fallback as the e-mail's language, instead of always `en`. A hand-written `JanusMail` fake (one not built by `janusMail()`) must add the `fallbackLocale` member.

## 0.22.0

### Minor Changes

- [#528](https://github.com/softistx/nxgt-janus/pull/528) [`0eeb7a8`](https://github.com/softistx/nxgt-janus/commit/0eeb7a863af66062c8ba43e7fcb574eb9884edd8) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The per-send `{ preheader }` is now rendered by `@softistx/mail-presets` 1.8.0 (a run-time `preheader` variable) instead of a rewrite of the rendered e-mail. The peer floor rises to `@softistx/mail` 1.5.0 (manifest format 2): consumers need `@softistx/mail` 1.5.0 or later (peer `>=1.5.0 <2`). The send that threw "the e-mail holds no hidden preheader to replace" no longer exists.

## 0.21.0

### Minor Changes

- [#525](https://github.com/softistx/nxgt-janus/pull/525) [`c3ee8e3`](https://github.com/softistx/nxgt-janus/commit/c3ee8e3aeac40743dbc3131c515e072c85d9cfec) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The seven e-mails that take send options (`verifyEmail`, `resetPassword`, `signInCode`, `magicLink`, `changeEmail`, `stepUp`, `invitation`) accept `{ preheader }`, which replaces the default e-mail's preheader for that send, in the HTML's hidden line and the text's first paragraph; left out, the catalogue's stays. A custom template is given it as its `preheader` variable. A blank or non-string value throws `janusMail.<method>: preheader must be a non-empty string`.

- [#521](https://github.com/softistx/nxgt-janus/pull/521) [`e9b44f8`](https://github.com/softistx/nxgt-janus/commit/e9b44f88aa6e2c7c5f1bdc5c0239c36416487b44) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `securityNotices({ mail, user, when?, device?, providerLabel? })`, a `janus({ events })` listener that sends the notices of the security events that have a template, in the account's language: password changed or reset (not a first password), e-mail changed (to the former address), two-factor enabled and disabled, recovery code used, new device (with `device`), social account and passkey added or removed. `user.passkeyCloneSuspected` and `user.recoveryCodesRegenerated` have no template and send nothing. `@softistx/mail` stays at `>=1.4.0 <2`: `pickLocale` and `WantedLocales` are in 1.4.0.

### Patch Changes

- Updated dependencies [[`fd7e81e`](https://github.com/softistx/nxgt-janus/commit/fd7e81e365752293e303f72db0501c0d56b3a9a6), [`c4a0c2d`](https://github.com/softistx/nxgt-janus/commit/c4a0c2dd3182a0e703ec8b191eb9f682b3b1f7af)]:
  - @softistx/janus@0.44.0

## 0.20.1

### Patch Changes

- [#490](https://github.com/softistx/nxgt-janus/pull/490) [`cc2d05a`](https://github.com/softistx/nxgt-janus/commit/cc2d05a781da6cadffe7f81a30d71749586f1991) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The `invitation` e-mail's docs no longer say `@softistx/janus` has no invitation flow: they point at its invitations guide, whose recipe sends the code `invitations.issue` and `resend` answer through `mail.invitation`.

- [#485](https://github.com/softistx/nxgt-janus/pull/485) [`7911f86`](https://github.com/softistx/nxgt-janus/commit/7911f8619bda4c5895d9cf8a6381720df9a93ba0) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Fix the default e-mails: the plain-text part no longer starts with a bare brand line and the kind badge's glyph line, nor repeats the action link under "If the button does not work"; the invitation's expiry line is muted like the other e-mails'; the header logo (`brand.logoUrl`) is now drawn 32 px high, its width following the image.
- Updated dependencies [[`029d3d4`](https://github.com/softistx/nxgt-janus/commit/029d3d4848a603f43afedc3321c25557dcdecd04), [`226ea08`](https://github.com/softistx/nxgt-janus/commit/226ea08337a823386492a6f7d9f3fab209d6176d), [`a6ab575`](https://github.com/softistx/nxgt-janus/commit/a6ab5752b373b1f2b300b0142f5161ceaa1fadd6)]:
  - @softistx/janus@0.43.0

## 0.20.0

### Minor Changes

- [#464](https://github.com/softistx/nxgt-janus/pull/464) [`4adcda0`](https://github.com/softistx/nxgt-janus/commit/4adcda0580ec824dd8a4bc7a06e49c4bb50171ea) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `janusMail({ brand: { name, color: '#rrggbb' } })` colours the action button and the links of the default e-mails, each nudged to AA in light and dark; a bad value throws `brand.color must be a colour as #rrggbb, or left out`. Built on `@softistx/mail-ui` 1.5.0's `BRAND_COLOR_AT_SEND`: a second, brandable set of e-mails is recoloured at send time with `@softistx/mail/brand-color` and loaded on the first coloured send. Without `brand.color` the neutral set is sent as before, except that `@softistx/mail-presets` 1.7.0 underlines the fallback link. The `@softistx/mail` peer's floor rises to 1.4.0.

## 0.19.0

### Minor Changes

- [#462](https://github.com/softistx/nxgt-janus/pull/462) [`afe80d1`](https://github.com/softistx/nxgt-janus/commit/afe80d126441ff668464bb5d63526f522cb55a3d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The passkey-added and social-linked e-mails show the "Not you?" callout as a bold lead-in then the action, from `@softistx/mail-presets` 1.6.0's opt-in `presetLeadIns` (falling back to the one sentence when the catalogue is not listed). Built on `@softistx/mail-ui` 1.4.0, whose dark muted pair is the one janus-mail already used, so the build no longer overrides it.

## 0.18.0

### Minor Changes

- [#455](https://github.com/softistx/nxgt-janus/pull/455) [`694e7e0`](https://github.com/softistx/nxgt-janus/commit/694e7e0bef89b03acdecc8f2a056ab0c41cb2015) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The default e-mails adopt the modern design of `@softistx/mail-ui` 1.3.0 and `@softistx/mail-presets` 1.5.2: a badge above the title for the kind of e-mail (success, security or action), a footer that says why it was sent and "Sent by {brand}", restyled buttons and links, and shorter titles on the passkey, social-account and invitation e-mails.
  
  `janusMail({ brand })` also takes `{ name, logoUrl?, supportUrl? }`: `logoUrl` puts an image in the header instead of the name, `supportUrl` adds a "Need help? Contact us" link to the footer and the text part. Both are absolute `http(s)` URLs (`supportUrl` may be `mailto:`), validated at wiring, optional, and given to your templates as `logoUrl` and `supportUrl` only when set. A `brand` string works as before.

## 0.17.0

### Minor Changes

- [#437](https://github.com/softistx/nxgt-janus/pull/437) [`1e5cc03`](https://github.com/softistx/nxgt-janus/commit/1e5cc038628e2e1162e9bc9db48ce5b27e2b3966) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `mail.passkeyAdded(to, { passkey, when })` and `mail.passkeyRemoved(to, { passkey, when })`, notices in English and French for `user.passkeyAdded` and `user.passkeyRemoved`: they show the passkey's name (never its credential id) and when, with a button to `links.secureAccount()`. Nineteen templates now. BREAKING for a custom locale: a locale beyond `en` and `fr` must also pass `passkeyAdded` and `passkeyRemoved`. `user.passkeyRemoved` fires once per passkey when the second factor is disabled; debounce in your listener for a single mail.

### Patch Changes

- Updated dependencies [[`519f5a7`](https://github.com/softistx/nxgt-janus/commit/519f5a74d99604830a7b7b5a8c5f596f50ee3946), [`79654ce`](https://github.com/softistx/nxgt-janus/commit/79654ce888d6ce6974d078055c69b476550d1753), [`a1d3caf`](https://github.com/softistx/nxgt-janus/commit/a1d3caf90f182772792e0a0450739beaf68db5d0), [`f61b81a`](https://github.com/softistx/nxgt-janus/commit/f61b81aa10d32c0a5667b75757249338a2a68183)]:
  - @softistx/janus@0.42.0

## 0.16.0

### Minor Changes

- [#417](https://github.com/softistx/nxgt-janus/pull/417) [`f1e7868`](https://github.com/softistx/nxgt-janus/commit/f1e7868b3dbb1b79b0848db7d917eb012c4ec4e1) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `mail.invitation(to, { inviter, organization, role?, link, expiresAt })`, an invitation e-mail in English and French: who invited, to which organisation, optionally as which role, a button to your own accept page and when it expires. Mail only, janus has no invitation flow. Seventeen templates now: a locale beyond `en` and `fr` must also pass `invitation`.

### Patch Changes

- Updated dependencies [[`2c7cd4b`](https://github.com/softistx/nxgt-janus/commit/2c7cd4bda7b6450788edfe63b40adc22992eeaf9)]:
  - @softistx/janus@0.41.0

## 0.15.2

### Patch Changes

- Updated dependencies [[`4ad42ff`](https://github.com/softistx/nxgt-janus/commit/4ad42ffdc21b84b0a27254eef8d3e07ce0ef3233)]:
  - @softistx/janus@0.40.0

## 0.15.1

### Patch Changes

- Updated dependencies [[`a123440`](https://github.com/softistx/nxgt-janus/commit/a123440b05f742b3ac56dbc20c07a8f62cef8a1f)]:
  - @softistx/janus@0.39.0

## 0.15.0

### Minor Changes

- [#384](https://github.com/softistx/nxgt-janus/pull/384) [`90b007e`](https://github.com/softistx/nxgt-janus/commit/90b007eb34d3703ec0caf1312857bb72cabd5e2f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `mail.socialLinked(to, { provider, when })` and `mail.socialUnlinked(to, { provider, when })`, the security notices of a social account linked to, or removed from, a user's account, for `@softistx/janus` 0.38's `user.socialLinked` and `user.socialUnlinked` events. Built in `en` and `fr`, naming the provider and the time, with a button to `links.secureAccount()`. The package now holds sixteen templates: `socialLinked` and `socialUnlinked` join `JanusMailTemplateName`, so a `templates` for a locale beyond `en` and `fr` must pass them too.

- [#384](https://github.com/softistx/nxgt-janus/pull/384) [`90b007e`](https://github.com/softistx/nxgt-janus/commit/90b007eb34d3703ec0caf1312857bb72cabd5e2f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - BREAKING: depends on `@softistx/mail` and the `mail-*` build packages (`mail-config`, `mail-i18n`, `mail-presets`, `mail-ui`) from GitHub Packages in place of the `@nxgt/*` packages of the same names. Install the `@softistx/*` package(s) and drop the `@nxgt/*` one(s), then change your imports; the peer floor is raised to the `@softistx` release listed in `peerDependencies`.

### Patch Changes

- Updated dependencies [[`bc217b5`](https://github.com/softistx/nxgt-janus/commit/bc217b58b10f10df63a2a757ae2ceddbb2f4d1fd)]:
  - @softistx/janus@0.38.1

## 0.14.1

### Patch Changes

- Updated dependencies [[`e6431dc`](https://github.com/softistx/nxgt-janus/commit/e6431dc3ac7a161db229badedefb984047fb3944), [`30d0805`](https://github.com/softistx/nxgt-janus/commit/30d080504ba4248849ec5c1e0096625db7a04459)]:
  - @softistx/janus@0.38.0

## 0.14.0

### Minor Changes

- [#367](https://github.com/softistx/nxgt-janus/pull/367) [`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Renamed from its @nxgt/ name; published to GitHub Packages (private).

### Patch Changes

- Updated dependencies [[`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c)]:
  - @softistx/janus@0.37.0

## 0.13.3

### Patch Changes

- Updated dependencies [[`f66234a`](https://github.com/softistx/nxgt-janus/commit/f66234a6d91a61d5fc08150d9b2fa24bc210885a), [`435a5ba`](https://github.com/softistx/nxgt-janus/commit/435a5ba6e076ccd9889f8480b67d40a192860b30), [`dc9854b`](https://github.com/softistx/nxgt-janus/commit/dc9854b70d3eb8277ccae5f7888261e521619bb5), [`1eea0ed`](https://github.com/softistx/nxgt-janus/commit/1eea0edf2f8234de7953db37c3f83a97ce101671)]:
  - @nxgt/janus@0.36.0

## 0.13.2

### Patch Changes

- Updated dependencies [[`c4f25d3`](https://github.com/softistx/nxgt-janus/commit/c4f25d32bbf0687d948682d5d30dcbb4f22a1221)]:
  - @nxgt/janus@0.35.0

## 0.13.1

### Patch Changes

- Updated dependencies [[`9981a1a`](https://github.com/softistx/nxgt-janus/commit/9981a1a52af54eb5ac9e09d88367bccba7a7e118)]:
  - @nxgt/janus@0.34.0

## 0.13.0

### Minor Changes

- [#288](https://github.com/softistx/nxgt-janus/pull/288) [`75aee5b`](https://github.com/softistx/nxgt-janus/commit/75aee5ba51f15bbbc81f7db66882624e6360e3db) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Render the default e-mails from memory: the inlined templates go to `@nxgt/mail`'s `createMailRenderer({ files })`, so nothing is written to a temporary folder and `TMPDIR` no longer has to be writable. The `@nxgt/mail` peer floor rises to `>=1.1.0 <2`.

## 0.12.0

### Minor Changes

- [#285](https://github.com/softistx/nxgt-janus/pull/285) [`2f3328f`](https://github.com/softistx/nxgt-janus/commit/2f3328f20398519d36e526fe9804df12be310d6d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Inline the default e-mails in the package's JavaScript, so an application can bundle `@nxgt/janus-mail` (`bun build`, esbuild, Vite) without losing its `mails/` folder. New requirement: a writable `TMPDIR` at the first render, where the e-mails are written to a private folder, read and removed (a plain `Error` naming it otherwise). The `mails/` folder is no longer shipped. Fixes [#284](https://github.com/softistx/nxgt-janus/issues/284).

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

- [#272](https://github.com/softistx/nxgt-janus/pull/272) [`6c61553`](https://github.com/softistx/nxgt-janus/commit/6c6155340e997b104e88a283902c0fe8292ea7a2) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `mail.signUpAttempted(to, { device?, time? })` e-mails the owner of an address someone tried to sign up with, for a sign-up that answers the same whether the address is new or taken. It is the new `signUpAttempted` template, built from `@nxgt/mail-presets` 1.3.0's `sign-up-attempted` in English and French, and links to `links.getStarted()`. A missing `device` or `time` reads "Unknown" ("Inconnu") in the send's locale. There are now fourteen templates: `templates` written for a locale beyond `en` and `fr` must add `signUpAttempted`.

## 0.10.7

### Patch Changes

- Updated dependencies [[`689e0ce`](https://github.com/softistx/nxgt-janus/commit/689e0ce3ab57d3dfc3a9e0f08dd6aad8ebdf44f6)]:
  - @nxgt/janus@0.30.0

## 0.10.6

### Patch Changes

- Updated dependencies [[`a88acf0`](https://github.com/softistx/nxgt-janus/commit/a88acf0f4e364f413a2b3ad0ae1d11494ffb0241), [`a953d84`](https://github.com/softistx/nxgt-janus/commit/a953d845ff61140be80af7fd3eb805876f1e1b38)]:
  - @nxgt/janus@0.29.0

## 0.10.5

### Patch Changes

- Updated dependencies [[`ba8ac81`](https://github.com/softistx/nxgt-janus/commit/ba8ac81c6f8149b0063541172c994ed5e5990b91)]:
  - @nxgt/janus@0.28.0

## 0.10.4

### Patch Changes

- Updated dependencies [[`9783db4`](https://github.com/softistx/nxgt-janus/commit/9783db4f9f68585f45821ce7013aa65d4c4ab5dc)]:
  - @nxgt/janus@0.27.0

## 0.10.3

### Patch Changes

- Updated dependencies [[`1795b95`](https://github.com/softistx/nxgt-janus/commit/1795b952cc3070c72034ca8aedb7457c45888fde)]:
  - @nxgt/janus@0.26.0

## 0.10.2

### Patch Changes

- Updated dependencies [[`edabeb3`](https://github.com/softistx/nxgt-janus/commit/edabeb310e1e944c0f555979d5f119302f35618b)]:
  - @nxgt/janus@0.25.0

## 0.10.1

### Patch Changes

- Updated dependencies [[`7e3bfc8`](https://github.com/softistx/nxgt-janus/commit/7e3bfc837dc8586a41f7630dc98fd48ee199622f), [`04f378c`](https://github.com/softistx/nxgt-janus/commit/04f378c37a55d6b6c9609aab4394e749c6950be2), [`311c80d`](https://github.com/softistx/nxgt-janus/commit/311c80db5875e9e878dfff946b71deac6bf58b16)]:
  - @nxgt/janus@0.24.0

## 0.10.0

### Minor Changes

- [#224](https://github.com/softistx/nxgt-janus/pull/224) [`765aee8`](https://github.com/softistx/nxgt-janus/commit/765aee8645498cebc970c10bc078d35e58bdc3a5) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `mail.changeEmail(issued, to, options?)` sends the link `auth.<type>.changeEmail.send(user, newEmail)` issued, to `issued.email` — the new address — with the `confirm-new-email` preset of `@nxgt/mail-presets` 1.2.0, in English and French: it greets `to.name`, says the account moves to this address once the link is followed, and how long it lasts. `links` gains `changeEmail: (token) => string`, optional like `magicLink`: links written before it keep compiling, and the send is a `TypeError` without it. Thirteen templates now (`changeEmail`), so a `templates` for a locale beyond `en` and `fr` must add it. `emailChanged` still tells the former address once the link is redeemed.

### Patch Changes

- Updated dependencies [[`208ecd1`](https://github.com/softistx/nxgt-janus/commit/208ecd12f8a00575fcde53e87e83b871994ae799)]:
  - @nxgt/janus@0.23.1

## 0.9.8

### Patch Changes

- [#222](https://github.com/softistx/nxgt-janus/pull/222) [`ac97720`](https://github.com/softistx/nxgt-janus/commit/ac9772055064c44a6ea022434a232d8639a6cab2) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The README warns that no template sends `changeEmail`'s link yet: `mail.verifyEmail(issued)` is not its mail. Send the change link with your own mailer for now; `mail.emailChanged` still tells the former address.
- Updated dependencies [[`349664c`](https://github.com/softistx/nxgt-janus/commit/349664c16b994a4957ad2e37580b67fd0f2cb22d), [`edbd4f3`](https://github.com/softistx/nxgt-janus/commit/edbd4f3b5a2faed9e2ee8a59ead8910b4b9031ff)]:
  - @nxgt/janus@0.23.0

## 0.9.7

### Patch Changes

- [#211](https://github.com/softistx/nxgt-janus/pull/211) [`01867bc`](https://github.com/softistx/nxgt-janus/commit/01867bc438ec82cdcf867ab755a2af72874346bc) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept TypeScript 7 as well as 6: the `typescript` peer is `^6.0.3 || ^7.0.0`. The packages use TypeScript for its type-level API only, and the type tests, including every compile-time refusal, pass under 7.0.2.
- Updated dependencies [[`01867bc`](https://github.com/softistx/nxgt-janus/commit/01867bc438ec82cdcf867ab755a2af72874346bc)]:
  - @nxgt/janus@0.22.1

## 0.9.6

### Patch Changes

- Updated dependencies [[`8d9256d`](https://github.com/softistx/nxgt-janus/commit/8d9256dc52bf0c4dd5d489cad37c469cdd7ba812)]:
  - @nxgt/janus@0.22.0

## 0.9.5

### Patch Changes

- Updated dependencies [[`d450195`](https://github.com/softistx/nxgt-janus/commit/d450195141da06ffb138dd74159ee2865bdd7369)]:
  - @nxgt/janus@0.21.0

## 0.9.4

### Patch Changes

- Updated dependencies [[`e064597`](https://github.com/softistx/nxgt-janus/commit/e0645973a37b64ddd47aa4540fd195172888f9b6), [`9629708`](https://github.com/softistx/nxgt-janus/commit/962970815238b4e6684256c9e891b2e662d76b68)]:
  - @nxgt/janus@0.20.0

## 0.9.3

### Patch Changes

- Updated dependencies [[`3a4ecaa`](https://github.com/softistx/nxgt-janus/commit/3a4ecaada09a5063c9c803bab383f9c8d2fcb5e3)]:
  - @nxgt/janus@0.19.0

## 0.9.2

### Patch Changes

- [#198](https://github.com/softistx/nxgt-janus/pull/198) [`62a838f`](https://github.com/softistx/nxgt-janus/commit/62a838fe2bbb25743c556c80e7c3bd4bc8a49232) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the sending guide says `@nxgt/janus` 0.18 throttles the requests whose e-mails this package renders — `MAIL_THROTTLED` means there is nothing to send — and that a per-client limit stays the application's.
- Updated dependencies [[`62a838f`](https://github.com/softistx/nxgt-janus/commit/62a838fe2bbb25743c556c80e7c3bd4bc8a49232), [`9fd9e98`](https://github.com/softistx/nxgt-janus/commit/9fd9e987226994c551ae49b27277f52eba605f03)]:
  - @nxgt/janus@0.18.0

## 0.9.1

### Patch Changes

- [#184](https://github.com/softistx/nxgt-janus/pull/184) [`dba54d3`](https://github.com/softistx/nxgt-janus/commit/dba54d3ff4641c93759aac53abd29aa357f1d53b) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `newSignIn`'s e-mail text changes in two places:
  
  - **Its text part gives each row of the summary on one line** — `Device Firefox on macOS`, `Location Lyon, France`, `Time …`, one row per line with no blank line between — where it split each row into a label line and a value line. Built with `@nxgt/mail-config` 1.0.2 and `@nxgt/mail-presets` 1.1.1; the manifest stays format 1, and every other e-mail reads as before.
  - **A new sign-in sent without `location` says "Unknown"** — `Location Unknown`, `Lieu Inconnu` in French — in the recipient's locale, where it showed `—`. A locale beyond `en` and `fr`, sent through templates of your own, gets its language's text when that is `en` or `fr`, else "Unknown": pass `location` yourself there.
- Updated dependencies [[`1e71a5d`](https://github.com/softistx/nxgt-janus/commit/1e71a5d1ee4cb532a030f262412cecd10f25d3bc)]:
  - @nxgt/janus@0.17.1

## 0.9.0

### Minor Changes

- [#181](https://github.com/softistx/nxgt-janus/pull/181) [`c0a91ca`](https://github.com/softistx/nxgt-janus/commit/c0a91ca63f7baf8285bc6a73f8cad50410531070) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The new sign-in notice: `mail.newSignIn(to, { device, time, location? })`, built from `@nxgt/mail-presets`' `new-sign-in`, in English and French — "New sign-in to your account" / "Nouvelle connexion à votre compte", the device, where, when, and a button to `links.secureAccount()`. Send it when a janus sign-in answers `newDevice: true`, or on `user.newDeviceSignedIn`.
  
  ```ts
  if (signedIn.newDevice) await mail.newSignIn({ name, email, locale }, { device: 'Firefox on macOS', time });
  ```
  
  - Every value is the app's text in the recipient's locale; janus sees no IP, so `location` is the app's to compute. Left out, the e-mail shows `—`. Four new compile-time refusals: 50.
  - **Breaking for a locale beyond `en` and `fr`: `templates` must include `newSignIn`.** Twelve templates now. With `en` and `fr` only, nothing changes.
  - **Breaking for an exhaustive `switch` over `JanusMailTemplateName`**, which gains `'newSignIn'`.

### Patch Changes

- [#182](https://github.com/softistx/nxgt-janus/pull/182) [`bdf9937`](https://github.com/softistx/nxgt-janus/commit/bdf99374cf03fb60fa803022428b8f31b803f831) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the templates guide says "the notices other than `recoveryCodeUsed`" where it said "the four notices", since there are five.
- Updated dependencies [[`c0a91ca`](https://github.com/softistx/nxgt-janus/commit/c0a91ca63f7baf8285bc6a73f8cad50410531070)]:
  - @nxgt/janus@0.17.0

## 0.8.0

### Minor Changes

- [#179](https://github.com/softistx/nxgt-janus/pull/179) [`dbabb22`](https://github.com/softistx/nxgt-janus/commit/dbabb22fd60ffb4ce5707f6fb00201ef51d6e50e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The step-up's e-mail: `mail.stepUp(issued, to, options?)` sends what `@nxgt/janus`'s `auth.stepUp.request(user)` answered, once narrowed to `via: 'email'`, to `issued.email`. It is built from `@nxgt/mail-presets` 1.1.0's `confirm-action`, in English and French: "Your confirmation code" / "Votre code de confirmation", a greeting by `to.name`, the code, how long it lasts, read from `issued.expiresAt` — "This code expires in 10 minutes." — and a **Secure my account** button to `links.secureAccount()`, for a user who asked for nothing. The message names no action.
  
  ```ts
  const issued = await auth.stepUp.request(current.user);
  if (issued.via === 'email') await mail.stepUp(issued, { name: current.user.name, locale: current.user.locale });
  ```
  
  - `to` is required, unlike `signInCode`'s: the e-mail greets the user by name. It reads `via`, `code`, `email` and `expiresAt` only — never the challenge.
  - A step-up confirmed with the user's app (`via: 'secondFactor'`) sends nothing: un-narrowed, the answer is a compile error, and in JavaScript a `TypeError` — `janusMail.stepUp: via must be 'email' — a step-up confirmed with the user's app sends no e-mail` — before anything is rendered. Six new compile-time refusals: 46.
  - **Breaking for a locale beyond `en` and `fr`: `templates` must include `stepUp`.** Eleven templates now, and with such a locale every one is yours — a `templates` written for 0.7 is a compile error (`Property 'stepUp' is missing`), and a `TypeError` in JavaScript, until it has one. It is given `brand`, `name`, `code`, `expiresIn` and `link`. With `en` and `fr` only, `templates` stays partial and nothing changes.
  - **Breaking for an exhaustive `switch` over `JanusMailTemplateName`**, which gains `'stepUp'`.
  - The package builds eleven e-mails, from `@nxgt/mail-presets` 1.1.0; the manifest is still format 1, so the `@nxgt/mail` peer stays `>=0.1.0 <2`.

### Patch Changes

- Updated dependencies [[`dbabb22`](https://github.com/softistx/nxgt-janus/commit/dbabb22fd60ffb4ce5707f6fb00201ef51d6e50e)]:
  - @nxgt/janus@0.16.1

## 0.7.1

### Patch Changes

- [#176](https://github.com/softistx/nxgt-janus/pull/176) [`fba19d4`](https://github.com/softistx/nxgt-janus/commit/fba19d47836fb4dfbe11df7e5a184284082ac061) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the `twoFactorDisabled` notice is also sent on the `user.secondFactorDisabled` that `@nxgt/janus` 0.16's `signInCode.confirm` and `magicLink.confirm` send when their first proof of an e-mail removes a second factor; the `passwordChanged` notice's version is corrected to 0.16.
- Updated dependencies [[`530e301`](https://github.com/softistx/nxgt-janus/commit/530e301eaf523af0b4f1d637e1990564bde70489), [`fba19d4`](https://github.com/softistx/nxgt-janus/commit/fba19d47836fb4dfbe11df7e5a184284082ac061), [`819c954`](https://github.com/softistx/nxgt-janus/commit/819c95494bdefe372284ef25a630c3f601d7765a)]:
  - @nxgt/janus@0.16.0

## 0.7.0

### Minor Changes

- [#171](https://github.com/softistx/nxgt-janus/pull/171) [`a45c0df`](https://github.com/softistx/nxgt-janus/commit/a45c0df991b4a620fe86393d2b39ea37021336c6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The sign-in link's e-mail: `mail.magicLink(issued, to?, options?)` sends what `@nxgt/janus` 0.15's `auth.magicLink.request(email)` answered, once checked for `null`, to `issued.email`. It is built from `@nxgt/mail-presets` 1.0.1's `magic-link`, in English and French: "Your sign-in link" / "Votre lien de connexion", a **Sign in** button, and how long the link lasts, read from `issued.expiresAt` — "This link expires in 15 minutes."
  
  - The button is built by the new `links.magicLink(token)`. **It is optional**, for an application that sends no sign-in link. Without it, `mail.magicLink` throws a `TypeError` — `janusMail.magicLink: links.magicLink is missing — …` — before anything is rendered: no page can stand in for it. Point it at a page of yours that spends nothing, whose button posts the token to the route calling `auth.magicLink.confirm`.
  - A sign-in code's answer given to `magicLink` is a compile error: it has no token, and its challenge must never be mailed. Four new compile-time refusals: 40.
  - **Breaking for a locale beyond `en` and `fr`: `templates` must include `magicLink`.** Ten templates now, and with such a locale every one is yours — a `templates` written for 0.6 is a compile error (`Property 'magicLink' is missing`), and a `TypeError` in JavaScript, until it has one. It is given `brand`, `link` and `expiresIn`.
  - **Breaking for an exhaustive `switch` over `JanusMailTemplateName`**, which gains `'magicLink'`.
  - The package builds ten e-mails; the `@nxgt/janus` peer is 0.15.

### Patch Changes

- Updated dependencies [[`c69356d`](https://github.com/softistx/nxgt-janus/commit/c69356da514446558f728ac45981aaecef88be1d), [`3468e6b`](https://github.com/softistx/nxgt-janus/commit/3468e6b1e010e2e50cb0e2e0cf299f469aadf906)]:
  - @nxgt/janus@0.15.0

## 0.6.0

### Minor Changes

- [#167](https://github.com/softistx/nxgt-janus/pull/167) [`17ef79c`](https://github.com/softistx/nxgt-janus/commit/17ef79c1cf610ea1af55d99f02ed59dadb7a4d67) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The change notices on their events. `passwordChanged` and `emailChanged` are shown sent from `@nxgt/janus` 0.14's `user.passwordChanged` and `user.emailChanged` events, as the two-factor notices are, rather than right after the call — so the user is told whoever made the change. `emailChanged` goes to the event's `formerEmail`, the inbox the account just left (`@nxgt/mail-presets`' `email-changed` is written for the former address), naming the new one read from the user:
  
  ```ts
  if (event.type === 'user.emailChanged' && event.formerEmail != null) {
  	const user = await auth.get(event.userId);
  	await mail.emailChanged({ name: user.name, locale: user.locale, formerEmail: event.formerEmail, newEmail: user.email });
  }
  ```
  
  No change to the methods themselves. Two more plausible mistakes are refused at compile time, thirty-six in all: `event.formerEmail` passed unchecked — it is `null` for a user who had no e-mail — and the event itself passed as the recipient.

### Patch Changes

- Updated dependencies [[`f171ae3`](https://github.com/softistx/nxgt-janus/commit/f171ae3abed8780e9cf61999daf48a3d2cd192ef), [`b3c2487`](https://github.com/softistx/nxgt-janus/commit/b3c248732df07bac2d5ca4e8d218092b491b7b10)]:
  - @nxgt/janus@0.14.0

## 0.5.2

### Patch Changes

- Updated dependencies [[`fac44ba`](https://github.com/softistx/nxgt-janus/commit/fac44baa935d90c451d05b942c8158606da2f1b2)]:
  - @nxgt/janus@0.13.0

## 0.5.1

### Patch Changes

- Updated dependencies [[`87852d5`](https://github.com/softistx/nxgt-janus/commit/87852d5652adcc9a980d9a5f700d27defadffcd7), [`1c7d59e`](https://github.com/softistx/nxgt-janus/commit/1c7d59eb7e74ee6e10c662af90fbd097a4132199)]:
  - @nxgt/janus@0.12.0

## 0.5.0

### Minor Changes

- [#154](https://github.com/softistx/nxgt-janus/pull/154) [`f29fd6e`](https://github.com/softistx/nxgt-janus/commit/f29fd6eb970ec1fd05de1b1cb86a9210d0e894a6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - New e-mail: `mail.recoveryCodeUsed(to, { when, recoveryCodesLeft })`. It tells `to.email` that one of their recovery codes was used to sign in without their phone, says when, and says how many codes are left. It is built in English and French from `@nxgt/mail-presets` 1.0.0's `recovery-code-used`. Send it on `@nxgt/janus`'s `user.recoveryCodeUsed` event. That event carries only the user's id, so read the count with `auth.secondFactor.recoveryCodesLeft(user)` (new in `@nxgt/janus` 0.11):
  
  ```ts
  if (event.type === 'user.recoveryCodeUsed') {
  	const user = await auth.get(event.userId);
  	const recoveryCodesLeft = await auth.secondFactor.recoveryCodesLeft(user);
  	if (recoveryCodesLeft === null) return; // the factor was turned off since
  	const when = new Intl.DateTimeFormat(user.locale, { dateStyle: 'long', timeStyle: 'short', timeZone }).format(event.occurredAt);
  	await mail.recoveryCodeUsed({ name: user.name, locale: user.locale, email: user.email }, { when, recoveryCodesLeft });
  }
  ```
  
  - `when` is text. Format it in the recipient's locale and time zone.
  - `recoveryCodesLeft` is either a count or a sentence. A count is written with the preset's plural in the recipient's locale: "You have 1 recovery code left.", "Il ne vous reste aucun code de récupération.". The plural is parsed when this package is built, so no Maizzle and no ICU parser run in your server. A string is sent as is. For a locale beyond `en` and `fr`, pass the sentence: a count there is a `TypeError`.
  - The button links to the new `links.recoveryCodes()`, the page where the user regenerates their codes. The link is optional. Without it, the e-mail links to `links.secureAccount()`, so a `links` written for 0.4 still compiles and runs.
  
  `janusTemplates()`, `JanusMailTemplates` and `JanusMailVariables` gain the `recoveryCodeUsed` template, whose variables are `brand`, `name`, `when`, `recoveryCodesLeft` (a sentence) and `link`. **With a locale beyond `en` and `fr`, `templates` must now include `recoveryCodeUsed` too.** Until it does, the call does not compile, and in JavaScript `janusMail()` throws a `TypeError` that lists the missing templates.
  
  The link under the button is now readable in both modes. The e-mails are built with `@nxgt/mail-ui` 1.0.0, whose info blue has a dark value (`color-info-dark`), so each mode gets its own blue. On the light card it is `#1d4ed8`, 6.70:1 (it was `#54a2ff`, 2.63:1). On the dark card it is `#93c5fd`, 9.89:1 (it was 6.78:1). Every text of the default e-mails now reads at 4.5:1 or more in both modes. An override that returns its own `html` is not affected.
  
  The `@nxgt/mail` peer widens to `>=0.1.0 <2`, so `@nxgt/mail` 1.0 and its transports are accepted. The floor is still 0.1.0 and is still tested. The manifest is still format 1. The e-mails are rebuilt with `@nxgt/mail-config`, `@nxgt/mail-i18n`, `@nxgt/mail-ui` and `@nxgt/mail-presets` 1.0.1. Apart from the link's colours, the eight existing e-mails' text parts, subjects and variables are unchanged. Five new compile-time refusals bring the count to 34.

### Patch Changes

- Updated dependencies [[`9e4bbf5`](https://github.com/softistx/nxgt-janus/commit/9e4bbf53891d98be7291f2e7589a5451903bfa73)]:
  - @nxgt/janus@0.11.0

## 0.4.2

### Patch Changes

- Updated dependencies [[`af8bf10`](https://github.com/softistx/nxgt-janus/commit/af8bf104d671f17a843d672ae86ae9ddad2559fb), [`7a419b9`](https://github.com/softistx/nxgt-janus/commit/7a419b9989de593b354dbf1ffdf6791202be6c0b), [`0789c39`](https://github.com/softistx/nxgt-janus/commit/0789c39bcc86f0b14738032020254b2d9465da0f), [`c9bcfe0`](https://github.com/softistx/nxgt-janus/commit/c9bcfe0ff6eff1347f6116a773be2df9d3893fa6)]:
  - @nxgt/janus@0.10.0

## 0.4.1

### Patch Changes

- [#144](https://github.com/softistx/nxgt-janus/pull/144) [`be48136`](https://github.com/softistx/nxgt-janus/commit/be48136e8c2bd055cc3c8179aee09597ed22f106) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Every muted text in the e-mails now reads at 4.5:1 or more, in both modes. In dark mode the sign-in code's box is a slate a step above the dark card (`#1e293b`) with light code on it (`#cbd5e1`, 9.85:1), where it was a mid slate with near-black code. The footer turns the same light slate, 13.31:1 on the dark page, where it kept its light grey at 4.15:1; the closing "if you did not ask for this" turns it too, 12.01:1 on the dark card, a step below the body text rather than as bright. In light mode the muted grey is a shade darker, `#5f718a` for `#62748e`: 4.53:1 on the page and 4.56:1 on the error notice's alert (4.67:1 on the warning's), from 4.33:1 and 4.36:1. The e-mails are rebuilt with `@nxgt/mail-ui` 0.7.0, whose `NxCode` text follows `color-muted-foreground-dark`, and `@nxgt/mail-presets` 0.4.3. Gmail still shows the light e-mail. The text parts, the subjects, the variables, the manifest (format 1) and the JavaScript are unchanged. The `@nxgt/mail` peer stays `>=0.1.0 <1`. An override that returns its own `html` is not affected.

## 0.4.0

### Minor Changes

- [#135](https://github.com/softistx/nxgt-janus/pull/135) [`1d9040b`](https://github.com/softistx/nxgt-janus/commit/1d9040b0fa8fd5dda18ff2e3b002eb8e0a66f93e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A new e-mail: `mail.welcome(to)`. It welcomes `to.email` by name ("Welcome, Ada" / "Bienvenue, Ada"), and its **Get started** button links to the new `links.getStarted()`, the page where a new user starts: your home page, or your sign-in page for an account someone else created. It is built in English and French from `@nxgt/mail-presets` 0.4.2's `welcome`. Send it on `@nxgt/janus`'s `user.created` event, which `auth.signUp` and `auth.create` send once the user is inserted:
  
  ```ts
  if (event.type === 'user.created') {
  	const user = await auth.get(event.userId);
  	await mail.welcome({ name: user.name, locale: user.locale, email: user.email });
  }
  ```
  
  **`links` must now include `getStarted`.** Until it does, the `janusMail()` call does not compile, and in JavaScript `janusMail()` throws `TypeError: janusMail: links.getStarted must be a function`. Add it even if you never send the welcome.
  
  `janusTemplates()`, `JanusMailTemplates` and `JanusMailVariables` gain the `welcome` template. **With a locale beyond `en` and `fr`, `templates` must now include `welcome` too.** Until it does, the call does not compile, and in JavaScript `janusMail()` throws a `TypeError` that lists the missing templates.

## 0.3.2

### Patch Changes

- [#134](https://github.com/softistx/nxgt-janus/pull/134) [`ec0cc80`](https://github.com/softistx/nxgt-janus/commit/ec0cc80138deb8eaa68a08fb1f799bfb0bdb2f20) Thanks [@SteveGT96](https://github.com/SteveGT96)! - In dark mode the sign-in code's box is no longer a light slab. It is now a mid slate (`#94a3b8`), a clear step above the dark card (6.95:1), and the code on it stays near-black, at 7.76:1. The page behind the card is darker again (`#040a19`), so the card stands out from it more than in 0.3.1. The e-mails are rebuilt with `@nxgt/mail-ui` 0.6.0 and `@nxgt/mail-presets` 0.4.2. The footer and the notices' "if this was not you" line keep their colour. Gmail still shows the light e-mail. Light mode, the text parts, the subjects, the variables, the manifest (format 1) and the JavaScript are unchanged. The `@nxgt/mail` peer stays `>=0.1.0 <1`. An override that returns its own `html` is not affected.

## 0.3.1

### Patch Changes

- [#127](https://github.com/softistx/nxgt-janus/pull/127) [`bb91c57`](https://github.com/softistx/nxgt-janus/commit/bb91c573a4e32cd442e257c1c9c374e20adfb8e3) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The button now shows in dark mode. Until now it kept its near-black colour on the dark card, where it all but vanished (1.2:1). Under dark mode it is now near-white (`#fafafa`, 17:1 against the card) with near-black text (`#18181b`), in every client that follows dark mode; Gmail still shows the light e-mail. The page behind the card follows the new colour and sits a shade lighter, close to the card, which its border outlines. The e-mails are rebuilt with `@nxgt/mail-ui` 0.5.0, `@nxgt/mail-presets` 0.4.1 and `@nxgt/mail-i18n` 0.6.0. Light mode, the text parts, the subjects, the variables, the manifest (format 1) and the JavaScript are unchanged. The `@nxgt/mail` peer stays `>=0.1.0 <1`. An override that returns its own `html` is not affected.

## 0.3.0

### Minor Changes

- [#125](https://github.com/softistx/nxgt-janus/pull/125) [`f02c2f3`](https://github.com/softistx/nxgt-janus/commit/f02c2f387628bcd9d5c5ec30b8501c61c8c1f5a0) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Two new notices: `mail.twoFactorEnabled(to)` and `mail.twoFactorDisabled(to)`. They tell `to.email` that two-factor authentication was turned on or off, and link to `links.secureAccount()`, the page where the user manages their security settings. They are built in English and French from `@nxgt/mail-presets` 0.4.0's `two-factor-enabled` and `two-factor-disabled`. Send them on `@nxgt/janus`'s new `user.secondFactorEnabled` and `user.secondFactorDisabled` events:
  
  ```ts
  if (event.type === 'user.secondFactorDisabled') {
  	const user = await auth.get(event.userId);
  	await mail.twoFactorDisabled({ name: user.name, locale: user.locale, email: user.email });
  }
  ```
  
  `janusTemplates()`, `JanusMailTemplates` and `JanusMailVariables` gain the two templates. **With a locale beyond `en` and `fr`, `templates` must now include `twoFactorEnabled` and `twoFactorDisabled` too.** Until it does, the call does not compile, and in JavaScript `janusMail()` throws a `TypeError` that lists the missing templates.

### Patch Changes

- [#122](https://github.com/softistx/nxgt-janus/pull/122) [`4d48a34`](https://github.com/softistx/nxgt-janus/commit/4d48a348d82d80cc0a3e20083a3110fd2f398d54) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The e-mails now follow the reader's dark mode. They are rebuilt with `@nxgt/mail-ui` 0.4.0, `@nxgt/mail-presets` 0.4.0 and `@nxgt/mail-i18n` 0.5.0, and each HTML part declares `color-scheme: light dark`. A mail client that reads `prefers-color-scheme`, or Outlook's `[data-ogsc]`, shows a dark page, a dark card and light text when the reader is in dark mode. Gmail always shows the light e-mail, as before. The text parts, the subjects, the variables and the manifest (format 1) are unchanged, and so is the JavaScript. The `@nxgt/mail` peer stays `>=0.1.0 <1`. An override that returns its own `html` is not affected.
- Updated dependencies [[`0be654f`](https://github.com/softistx/nxgt-janus/commit/0be654f2fb2d02186cf68cab070d59b8b039d129)]:
  - @nxgt/janus@0.9.0

## 0.2.1

### Patch Changes

- [#102](https://github.com/softistx/nxgt-janus/pull/102) [`174478e`](https://github.com/softistx/nxgt-janus/commit/174478e444b5471810910e0db988e21b78899693) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The `TypeError` for a locale that `Intl` rejects now reads `janusMail: locales must be BCP 47 language tags, as 'fr-CA'`. The words "with hyphens" are gone: they misled for `i-klingon` or `x-foo`, which already hold hyphens and are refused anyway. The check itself is unchanged. Code that matches the old message text must match the new one.

- [#104](https://github.com/softistx/nxgt-janus/pull/104) [`26d0b69`](https://github.com/softistx/nxgt-janus/commit/26d0b69cae5d66ab0eb8367a5b153a26bdac4878) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The e-mails are now built with `@nxgt/mail-i18n` 0.4.0, `@nxgt/mail-ui` 0.3.0 and `@nxgt/mail-presets` 0.3.0, whose message keys moved to kebab-case. The package names no key, so the built `mails/` is byte for byte the same as before: the e-mails, their subjects, their variables and the manifest (format 1) are unchanged. The `@nxgt/mail` peer is unchanged.

## 0.2.0

### Minor Changes

- [#100](https://github.com/softistx/nxgt-janus/pull/100) [`3d5e5b7`](https://github.com/softistx/nxgt-janus/commit/3d5e5b7b71b3e8997136537c2004781630ba5df6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The verification, password-reset and sign-in code e-mails now say how long the link or code lasts: "This link expires in 1 hour.", "Ce lien expire dans 1 heure." The text is derived from the flow's `expiresAt` at send time, in the recipient's locale. The time left is rounded to the minute, then down to the largest whole unit (days, hours or minutes), and formatted with `Intl.NumberFormat`. To give your own wording, pass it as a third argument: `mail.verifyEmail(issued, to, { expiresIn: '24 heures' })`.
  
  - **Breaking.** There are two breaks:
    - `JanusMailVariables` gains `expiresIn` for `verifyEmail`, `resetPassword` and `signInCode`. Code that calls a template directly must now pass it, for example `janusTemplates().resetPassword({ …, expiresIn: '1 heure', locale })` or `mail.templates.verifyEmail({ …, expiresIn, locale })`. An override is given `expiresIn` and may ignore it.
    - `signInCode` now reads `issued.expiresAt`. An argument built by hand, such as `{ code, email }`, must add `expiresAt`. Passing the flow's answer whole still compiles.
  - **New errors.** A send whose `expiresAt` is not a valid `Date` (for example, a flow's answer that went through JSON) or is already in the past is a `TypeError`, and nothing is sent. So is a `clock` whose `now()` does not return a `Date`. `janusMail()` now also refuses, with a `TypeError`, any locale in `locales` that `Intl` rejects, such as `de_DE`. Write it as `de-DE`.
  - **Rebuilt e-mails.** The defaults are rebuilt with `@nxgt/mail-presets` 0.2.0, `@nxgt/mail-config` 0.2.1, `@nxgt/mail-ui` 0.2.0 and `@nxgt/mail-i18n` 0.3.1. The text parts no longer break a sentence across lines. The `@nxgt/mail` peer stays `>=0.1.0 <1`.
  - **New option.** `janusMail({ clock })` sets the clock the time left is measured against. Pass it the clock you gave `janus({ clock })`, such as a `fixedClock` in tests. It defaults to the system clock. Tests that give `janus()` a clock set in the past need it here too.
  - **New export.** `JanusMailSendOptions` is now exported.

## 0.1.0

### Minor Changes

- [#97](https://github.com/softistx/nxgt-janus/pull/97) [`9f196da`](https://github.com/softistx/nxgt-janus/commit/9f196da2edcd9231fdc3a21a5f928fa085bf5ab4) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The first release: the e-mails of `@nxgt/janus`'s flows — e-mail verification, password reset, sign-in code, and the notices *password changed* and *e-mail changed* — in English and French, sent through any `@nxgt/mail` transport. `janusMail({ mailer, from, brand, links })` takes what each flow answers, as it answers it; `janusTemplates()` answers the five default templates, without a mailer. The e-mails are built with Maizzle when this package is built and shipped in `mails/`, so your server only fills them in — your brand, the recipient's name, your links, every value escaped — with no template engine. Any one of them can be your own function, and a send rejects with the mailer's own `MailFailure` or `MailRefused`. Peers: `@nxgt/mail` 0.1 or later below 1, `@nxgt/janus` 0.8, and `typescript` 6. Keep the package external to your server bundle, so `mails/` is deployed with it.

### Patch Changes

- Updated dependencies [[`9f196da`](https://github.com/softistx/nxgt-janus/commit/9f196da2edcd9231fdc3a21a5f928fa085bf5ab4)]:
  - @nxgt/janus@0.8.8
