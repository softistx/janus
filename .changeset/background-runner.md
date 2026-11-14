---
'@softistx/janus': minor
---

Add `background(log?)`, a fire-and-forget runner for work that must not delay a response, such as the mail of a sign-up or password-reset flow that answers the same whether or not the account exists. `run(name, task)` starts `task` on a later microtask and never throws: a rejection, or an error thrown synchronously, is logged as `<name> failed in the background: <error>` through `log` (default `console.error`). `settled()` resolves once no task is running, including tasks started while it waits, so a spec can await it before reading the outbox. Import `background` and the `Background` and `BackgroundLog` types from `@softistx/janus`; you can delete a hand-written runner.

Fixes #757
