---
"@softistx/janus-oauth": minor
---

Token exchange carries RFC 9396 `authorization_details`. The new token inherits the subject token's live details when it stays on the subject's resource, `tokenExchange.policy` may narrow them (`authorizationDetails` in its answer; a detail the exchange does not hold is a `TypeError`), and they are dropped when the exchange re-targets another resource. A subject token that holds details and no scope now exchanges for its own resource. A request that sends `authorization_details` is `invalid_request`.

Breaking for the types: `OAuthTokenExchangeSubject` and `OAuthTokenExchangeContext` gain a required `authorizationDetails`, so a hand-built context must add it; `OAuthTokenExchangePolicy` gains an optional one.
