---
'@softistx/janus-social': minor
---

feat(social): `oidcConnections({ resolveHost })` replaces the DNS lookup of the URL guard, so a consumer can test discovery without mocking `node:dns/promises`; the `ResolveHost` type is exported. [#936](https://github.com/softistx/nxgt-janus/issues/936)
