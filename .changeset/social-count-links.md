---
"@softistx/janus": minor
"@softistx/janus-mongo": minor
"@softistx/janus-drizzle": minor
---

feat(janus): add `auth.social.countLinks({ provider })`, backed by the optional `SocialLinkStore.countSocialLinks(provider)` of the memory, MongoDB (partition-aware) and Drizzle stores, so an app can refuse deleting a provider users are still linked through. [#930](https://github.com/softistx/nxgt-janus/issues/930)
