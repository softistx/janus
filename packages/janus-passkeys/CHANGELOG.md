# @softistx/janus-passkeys

## 0.1.1

### Patch Changes

- [#459](https://github.com/softistx/nxgt-janus/pull/459) [`268a11e`](https://github.com/softistx/nxgt-janus/commit/268a11e5443a1ed1a9647b3c7124008de82d6975) Thanks [@SteveGT96](https://github.com/SteveGT96)! - With `@simplewebauthn/server` 14.1.0, a wrong origin or RP ID threw instead of answering `{ ok: false, reason: 'origin' | 'rpId' }`. The library now reports them with the codes `UNEXPECTED_ORIGIN` and `UNEXPECTED_RP_ID`; they are refused again, on 14.0.x and 14.1.x. A misconfigured expected origin or RP ID (`BAD_ARGUMENT`) is still thrown.

## 0.1.0

### Minor Changes

- [#440](https://github.com/softistx/nxgt-janus/pull/440) [`6cf4ada`](https://github.com/softistx/nxgt-janus/commit/6cf4ada595422315d6b82a0161d536bc4a41f2b4) Thanks [@SteveGT96](https://github.com/SteveGT96)! - First release: a WebAuthn `PasskeyVerifier` for `@softistx/janus` on `@simplewebauthn/server`.

### Patch Changes

- Updated dependencies [[`519f5a7`](https://github.com/softistx/nxgt-janus/commit/519f5a74d99604830a7b7b5a8c5f596f50ee3946), [`79654ce`](https://github.com/softistx/nxgt-janus/commit/79654ce888d6ce6974d078055c69b476550d1753), [`a1d3caf`](https://github.com/softistx/nxgt-janus/commit/a1d3caf90f182772792e0a0450739beaf68db5d0), [`f61b81a`](https://github.com/softistx/nxgt-janus/commit/f61b81aa10d32c0a5667b75757249338a2a68183)]:
  - @softistx/janus@0.42.0
