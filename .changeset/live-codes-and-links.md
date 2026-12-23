---
'@softistx/janus': minor
---

`signInCode: { live: 'all' }` and `magicLink: { live: 'all' }` keep every code or
link usable: a `request` cancels none of those sent before, and the one confirmed
spends the rest. Two requests at once, or a stranger's, no longer cancel the code
a user is about to type. Each code keeps its own challenge and its own five
attempts; the mail throttle bounds how many are live. `signInCode.live` covers
phone codes too. The default, `'latest'`, is unchanged.
