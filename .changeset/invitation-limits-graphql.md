---
'@softistx/janus-graphql': minor
---

The invitation fields bound their string arguments: `acceptInvitation`'s `password` at 1024 characters, `code` at 43 (accept and preview), and `scope`, `email`, `name`, `role`, `locale` and `ref` of `issueInvitation` at the core's maxima. A longer one is `BAD_USER_INPUT`, 400, with `extensions.field`, before `authorize`, a hash or a store is asked. Fixes #615
