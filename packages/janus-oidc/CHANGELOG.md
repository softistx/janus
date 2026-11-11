# @softistx/janus-oidc

## 0.1.0

### Minor Changes

- [#637](https://github.com/softistx/nxgt-janus/pull/637) [`e7aecaa`](https://github.com/softistx/nxgt-janus/commit/e7aecaaae2ee2ee06b3cc527c7d13dd5c6c07f2a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - First publish. `createOidcProvider` turns a `@softistx/janus-oauth` server into an OpenID Connect provider: the ID Token (`nonce`, `at_hash`, `auth_time`, `amr`, `acr`) in the token answer, userinfo by scope, and the discovery document, for one issuer or several.

### Patch Changes

- Updated dependencies [[`af6adba`](https://github.com/softistx/nxgt-janus/commit/af6adba2e591e234e72b344a0e40965c705c1328)]:
  - @softistx/janus-oauth@0.7.0
