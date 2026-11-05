---
'@softistx/janus-mail': minor
---

BREAKING: depends on `@softistx/mail` and the `mail-*` build packages (`mail-config`, `mail-i18n`, `mail-presets`, `mail-ui`) from GitHub Packages in place of the `@nxgt/*` packages of the same names. Install the `@softistx/*` package(s) and drop the `@nxgt/*` one(s), then change your imports; the peer floor is raised to the `@softistx` release listed in `peerDependencies`.
