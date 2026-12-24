---
'@softistx/janus': minor
---

`revokeEmailSignIns(email)`, on every user type with an e-mail, spends every
unspent sign-in code and magic link of an address: those of the user who holds
it, and those a type with `signUp` sent before anybody did, which no user id
reached. The address is read as a request reads it, the answer is the same
whether anybody holds it, and a store failure rejects with `STORE_FAILED`. It
ends no session. The user's phone codes are `signInCode` tokens, and are spent
too.

A code or link confirmation now spends the address's outstanding sign-up tokens
of **both** kinds before the session opens, so a link sent before the account
existed no longer signs in after a code created it, nor the reverse. On a type
with `signUp` this is up to two more store writes per confirmation; if they fail,
`confirm` rejects with `STORE_FAILED` and opens no session. A `request` still
spends nothing of the other kind.

Moving a user's e-mail with `update` or `changeEmail.confirm` now spends their
sign-in codes and magic links (phone codes included) before the new address is
written, so a move back can no longer revive one. A sign-up code or link is held
under the address, not the user, and is left: on a type with `signUp`, call
`revokeEmailSignIns` for the old and the new address after a move.
**Visible change:** a code or link sent before such a move is now refused with `TOKEN_SPENT`, no longer
`TOKEN_STALE`, which is left to an address written outside janus and to a
`request` in flight during the move. If the spend fails, the call rejects with
`STORE_FAILED` and the e-mail has not changed; `changeEmail.confirm` has spent
its change link by then.

No store port changes: the existing `tokens.spendUserTokens` is used, with the
keyed hash a sign-up token is held under as its `userId`, which a store already
keeps verbatim. A custom store needs nothing new.
