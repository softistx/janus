---
'@softistx/janus-graphql': minor
---

`passkeyResolvers({ firstFactor: true })` now types `Query.passkeySignInOptions` and `Mutation.passkeySignIn` as defined, so they are callable without a guard (#682). `PasskeyResolvers` takes the `firstFactor` flag as a type parameter, `PasskeyResolvers<F extends boolean = boolean>`; the default keeps the two fields optional, so existing uses of the bare type compile as before. Without `firstFactor: true` the fields stay optional.
