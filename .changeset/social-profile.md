---
'@softistx/janus': minor
---

`social.complete` now gives the application the provider's profile: a `profile: { name?, picture? }` on the `signedIn` and `linked` answers and on the `user.socialLinked` event (exported type `SocialProfileClaims`). `picture` is kept only as an absolute `https:` URL of at most 2048 characters and `name` as a non-blank string of at most 256; anything else is dropped. Data, never a trust signal: the core fetches and stores nothing, so an application that wants the picture as the avatar downloads it and calls `avatar.set` (new recipe in the avatars guide).
