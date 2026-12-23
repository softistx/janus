---
'@softistx/janus': minor
---

Sign up by an e-mailed code or link: `signInCode: { signUp: true }` and `magicLink: { signUp: true }` on a user type issue for an address nobody holds, writing no user; the first `confirm` creates the user with the e-mail proved, in one write, and answers `created: true`. A function in place of `true` refuses a creation (`TOKEN_UNKNOWN`). If somebody took the address meanwhile, the confirmation signs that holder in under the existing first-proof and second-factor rules. Off by default, where `request` answers `null` for nobody as before.
