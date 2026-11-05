---
'@softistx/janus-webhooks': minor
---

Accept the `user.socialLinked` and `user.socialUnlinked` events (15 types) and post them with their `provider` (`data.provider`, your name for the provider), read back by `verifyWebhook` as `event.provider`. Never the provider's account id or e-mail. A queue adapter must keep `provider` on these two events: the conformance suite gains a `queue.provider` case.
