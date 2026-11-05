---
'@softistx/janus': minor
---

Store the accounts a user links to an external provider: the optional `JanusStores.socialLinks` slot, a `SocialLinkStore` of `SocialLinkRecord`s keyed by `(provider, accountId)`, with an atomic insert-if-absent that answers the holder's record. `createMemoryStores()` provides it, `assertStores` checks it when present, deleting a user deletes their links, and the conformance suite gains 8 cases for the slot, one for the new `socialFlow` token kind and 5 outage cases (77 in all). Adapters need no change to keep compiling; one that wants social sign-in implements the slot and lists `socialFlow` among its token kinds. The sign-in flows follow in a later release.
