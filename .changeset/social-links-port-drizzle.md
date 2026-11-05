---
'@softistx/janus-drizzle': minor
---

Add the `social_links` table (primary key `(provider, account_id)`, `collate "C"`) and the `socialFlow` token kind, for `@softistx/janus`' optional `socialLinks` slot. `defineJanusTables` returns six tables. The stores wire the slot only when the `{ tables }` you pass include `socialLinks`, so an application that does not use social sign-in needs no migration (`drizzle-kit generate` still shows a harmless `tokens_kind` check diff, required only when social login is on); to turn it on, export `socialLinks`, migrate, and pass it. See "To 0.14" in the migration guide.
