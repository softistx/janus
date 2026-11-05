---
'@softistx/janus-telemetry': minor
---

Trace the social flows. `social.start`, `link`, `complete` and `unlink` are spans carrying `janus.social.provider` (the provider's name, never an account id); `social.complete` is counted with the sign-ins; `janus.social.signIn`, `janus.social.linked` and `janus.social.unlinked` are written as events. The new social error codes are classified (`PROVIDER_ERROR` a failure, the others refusals, so a social refusal leaves its span `ok`) and a refusal is logged by code and provider only: never a provider error's `cause`, the `userId` of an inactive user, a `returnTo`, an e-mail, a callback URL, a flow or an authorization URL.
