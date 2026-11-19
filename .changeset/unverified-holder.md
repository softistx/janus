---
'@softistx/janus': minor
'@softistx/janus-graphql': minor
'@softistx/janus-telemetry': minor
---

Social sign-in: `social.unverifiedHolder` decides what a provider-verified
sign-in does with a user who holds the e-mail and never proved it. `'refuse'`
(the default) keeps `EMAIL_NOT_VERIFIED_FOR_LINK`; `'replace'` makes the
provider's proof the first proof of the address: the user's social links, password, avatar,
second factor, passkeys, API keys and sessions go, the e-mail is verified,
then the account is linked and signed in. A function
`(holder, profile) => 'refuse' | 'replace'` allows it per provider and
address. Without it, anyone able to create an unverified account for an
address locked its owner out of the provider sign-in.

`social.complete`'s `signedIn` answer gains `replaced: boolean`, and
`SocialSignedIn` in `@softistx/janus-graphql` gains `replaced: Boolean!`. Code
that builds a `SocialCompleted` by hand (a test double) adds `replaced: false`.
New type export: `SocialUnverifiedHolder`.

Every first proof of an e-mail (a sign-in code or link, `verifyEmail.proveFirst`,
`'replace'`) now also spends what a session of the former holder left
waiting: an e-mail change, a link flow, a passkey registration and a step-up.
Before, a `changeEmail` link asked for before the proof still moved the
account afterwards. `social.complete` refuses, with `FLOW_MISMATCH`, a link
flow started before the user's e-mail was proved and completed after; the
user starts the link again. A user who holds the e-mail and lost its proof
between the lookup and the read is refused, not linked.

`@softistx/janus-telemetry`: `janus.social.signIn` carries
`janus.social.replaced`.
