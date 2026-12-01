---
'@softistx/janus': minor
---

A phone-first user type can have an optional e-mail as its second channel. With `phone: { field, signUp: true }`, `email: 'email'` naming an optional string field gives the type `verifyEmail`, `changeEmail` and `signInCode`: a member signed in by phone adds an e-mail with `changeEmail`, or has one the application set proved by `verifyEmail`, and signs in by it as the fallback. The phone stays the anchor: the e-mail's first proof on an account whose phone is proved stamps the proof and purges nothing (no password, factor or sessions dropped, the number kept), an e-mail nobody proved never signs in (`signInCode.request` answers `null`), and the phone's first proof detaches an e-mail nobody proved. A required phone is allowed beside the optional e-mail on such a type. New `findByPhone(phone)` on every type with a `phone` answers the holder of a number, E.164-normalised, or `null`, and spends no code. Existing types are unchanged. Fixes #1117.
