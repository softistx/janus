# @softistx/janus-oidc

## 0.2.0

### Minor Changes

- [#646](https://github.com/softistx/nxgt-janus/pull/646) [`da9d12e`](https://github.com/softistx/nxgt-janus/commit/da9d12e1703f2c3db5a2d6b1f3723875772acc13) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Sign ID Tokens with `findCurrentKey`, one decryption per token instead of one per published key; the signing-key store you pass must implement it (`@softistx/janus-oauth` with `findCurrentKey`). This is a minor, not a patch: the package's peer range on `@softistx/janus-oauth` moves to the release with `findCurrentKey` (^0.8.0), so a patch would break installs of ^0.1.0 consumers. Refs [#631](https://github.com/softistx/nxgt-janus/issues/631).

### Patch Changes

- Updated dependencies [[`da9d12e`](https://github.com/softistx/nxgt-janus/commit/da9d12e1703f2c3db5a2d6b1f3723875772acc13)]:
  - @softistx/janus-oauth@0.8.0

## 0.1.0

### Minor Changes

- [#637](https://github.com/softistx/nxgt-janus/pull/637) [`e7aecaa`](https://github.com/softistx/nxgt-janus/commit/e7aecaaae2ee2ee06b3cc527c7d13dd5c6c07f2a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - First publish. `createOidcProvider` turns a `@softistx/janus-oauth` server into an OpenID Connect provider: the ID Token (`nonce`, `at_hash`, `auth_time`, `amr`, `acr`) in the token answer, userinfo by scope, and the discovery document, for one issuer or several.

### Patch Changes

- Updated dependencies [[`af6adba`](https://github.com/softistx/nxgt-janus/commit/af6adba2e591e234e72b344a0e40965c705c1328)]:
  - @softistx/janus-oauth@0.7.0
